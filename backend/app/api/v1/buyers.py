from datetime import date, datetime, time, timezone

from fastapi import APIRouter, Depends, Query

from app.core.errors import AppError, bad_request
from app.dependencies.auth import Ctx, approved_agent
from app.models import constants as C
from app.repositories.owned import AgentRepo
from app.schemas.records import BuyerIn, RequirementIn
from app.services.agent_events import log_activity
from app.services.matching import match_properties
from app.services.property_service import clean_details, distance_m, normalize_facings, parse_facings
from app.services.serializers import buyer_brief, buyer_out, followup_out, requirement_out
from app.utils.common import contains_regex, paginate_meta, parse_decimal, rupees_to_paise, to_sqft, utcnow

router = APIRouter(prefix="/buyers", tags=["buyers"])

SORTS = {"newest": {"created_at": -1}, "oldest": {"created_at": 1}, "name_asc": {"name_lower": 1}, "updated": {"updated_at": -1},
         "price_asc": {"_req.max_budget_paise": 1}, "price_desc": {"_req.max_budget_paise": -1}}


def check_requirement(r: RequirementIn, prefix: str = "") -> None:
    """Mandatory buyer requirement fields (the frontend checks the same before saving)."""
    missing = []
    if not r.category:
        missing.append("category")
    if not (r.village or r.mandal or r.district or any(x.strip() for x in r.locations)):
        missing.append("village")
    if r.min_area in (None, "") and r.max_area in (None, ""):
        missing.append("max_area")
    elif not r.area_unit:
        missing.append("area_unit")
    if r.max_budget in (None, ""):
        missing.append("max_budget")
    if not (r.facings or r.facing):
        missing.append("facings")
    if missing:
        raise AppError(422, "INCOMPLETE_BUYER", "Complete the required buyer fields",
                       details=[{"field": prefix + f, "type": "missing", "params": {}, "message": "Required"} for f in missing])


def requirement_doc(r: RequirementIn) -> dict:
    min_b, max_b = rupees_to_paise(r.min_budget), rupees_to_paise(r.max_budget)
    if min_b is not None and max_b is not None and min_b > max_b:
        raise bad_request("Minimum budget cannot exceed maximum budget", "BUDGET_RANGE")
    min_a, max_a = parse_decimal(r.min_area, "area"), parse_decimal(r.max_area, "area")
    if (min_a is not None or max_a is not None) and not r.area_unit:
        raise bad_request("Select a measurement unit for the required area", "AREA_UNIT_REQUIRED")
    if min_a is not None and max_a is not None and min_a > max_a:
        raise bad_request("Minimum area cannot exceed maximum area", "AREA_RANGE")
    facings = normalize_facings(r.facings or ([r.facing] if r.facing else []), set(C.DIRECTIONS) | {"any"})
    doc = r.model_dump(exclude={"min_budget", "max_budget", "min_area", "max_area", "details", "facings", "facing", "expected_price_per_unit",
                                "road_distance_unit"})
    doc.update(min_budget_paise=min_b, max_budget_paise=max_b,
               min_area=str(min_a) if min_a is not None else None, max_area=str(max_a) if max_a is not None else None,
               min_sqft=to_sqft(min_a, r.area_unit), max_sqft=to_sqft(max_a, r.area_unit),
               details=clean_details(r.category, r.details), locations=[x for x in r.locations if x][:15],
               facings=facings, facing=facings[0] if len(facings) == 1 else None,
               expected_ppu_paise=rupees_to_paise(r.expected_price_per_unit), price_unit=r.price_unit or r.area_unit,
               road_distance_unit=r.road_distance_unit if r.max_road_distance is not None else None,
               max_road_distance_m=distance_m(r.max_road_distance, r.road_distance_unit))
    return doc


def _follow_up_dt(v) -> datetime | None:
    if v is None:
        return None
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    return datetime.combine(v, time(10, 0), tzinfo=timezone.utc)


async def _sync_follow_up(repo: AgentRepo, buyer: dict, previous=None) -> None:
    due = buyer.get("next_follow_up")
    if not due or due == previous:
        return
    await repo.follow_ups.insert({"title": f"Follow up with {buyer['full_name']}", "related_type": "buyer", "related_id": buyer["_id"],
                                  "related_name": buyer["full_name"], "due_at": due, "priority": "medium", "status": "pending",
                                  "description": "Scheduled from buyer record", "auto": True})


def _buyer_doc(data: BuyerIn) -> dict:
    doc = data.model_dump(exclude={"requirement"})
    doc["name_lower"] = data.full_name.lower()
    doc["next_follow_up"] = _follow_up_dt(data.next_follow_up)
    return doc


def prepare_buyer(data: BuyerIn) -> dict:
    """Validates a new buyer (same rules as the Buyers form) and returns the requirement document."""
    check_requirement(data.requirement, "requirement.")
    return requirement_doc(data.requirement)


async def insert_buyer(repo: AgentRepo, data: BuyerIn, req: dict, extra: dict | None = None) -> tuple[dict, dict]:
    """Stores a buyer and its primary requirement (used by the Buyers form and by Sell > New Buyer)."""
    doc = {**_buyer_doc(data), **(extra or {})}
    doc["buyer_ref"] = await repo.next_ref("buyer", "BY")
    b = await repo.buyers.insert(doc)
    r = await repo.buyer_requirements.insert({**req, "buyer_id": b["_id"], "is_primary": True})
    await _sync_follow_up(repo, b)
    await log_activity(repo, "created", "buyer", b["_id"], f"Added buyer {b['full_name']}", {"name": b["full_name"]})
    return b, r


@router.get("")
async def list_buyers(
    ctx: Ctx = Depends(approved_agent),
    q: str | None = Query(None, max_length=100), status: str | None = Query(None, max_length=30),
    category: str | None = Query(None, max_length=40), state: str | None = Query(None, max_length=80),
    district: str | None = Query(None, max_length=80), mandal: str | None = Query(None, max_length=80),
    min_budget: float | None = Query(None, ge=0), max_budget: float | None = Query(None, ge=0),
    facing: str | None = Query(None, max_length=200),
    created_from: date | None = None, created_to: date | None = None,
    sort: str = Query("newest", max_length=20), page: int = Query(1, ge=1, le=10000), page_size: int = Query(10, ge=1, le=100),
):
    repo = AgentRepo(ctx.agent_id)
    match: dict = {}
    if q:
        rx = contains_regex(q)
        match["$or"] = [{"full_name": rx}, {"mobile": rx}, {"buyer_ref": rx}]
    if status in C.BUYER_STATUSES:
        match["status"] = status
    created = {}
    if created_from:
        created["$gte"] = datetime.combine(created_from, time.min, tzinfo=timezone.utc)
    if created_to:
        created["$lte"] = datetime.combine(created_to, time.max, tzinfo=timezone.utc)
    if created:
        match["created_at"] = created
    rf: dict = {}
    if category in C.PROPERTY_CATEGORIES:
        rf["_req.category"] = category
    for k, v in (("state", state), ("district", district), ("mandal", mandal)):
        if v:
            rf[f"_req.{k}"] = contains_regex(v)
    dirs = parse_facings(facing)
    if dirs:  # buyers wanting any of these directions, or any facing
        rf["$and"] = [{"$or": [{"_req.facings": {"$in": dirs + ["any"]}}, {"_req.facing": {"$in": dirs + ["any"]}}]}]
    if min_budget is not None:  # budget ranges overlap
        rf["$or"] = [{"_req.max_budget_paise": {"$gte": rupees_to_paise(min_budget)}}, {"_req.max_budget_paise": None}]
    if max_budget is not None:
        rf["_req.min_budget_paise"] = {"$not": {"$gt": rupees_to_paise(max_budget)}}
    pipeline = [
        {"$match": match},
        repo.buyer_requirements.lookup("buyer_requirements", "_id", "buyer_id", "_reqs", [{"$match": {"is_primary": True}}, {"$limit": 1}]),
        {"$addFields": {"_req": {"$first": "$_reqs"}}},
    ]
    if rf:
        pipeline.append({"$match": rf})
    pipeline += [
        {"$sort": SORTS.get(sort, SORTS["newest"])},
        {"$facet": {"items": [{"$skip": (page - 1) * page_size}, {"$limit": page_size}, {"$project": {"_reqs": 0}}], "total": [{"$count": "n"}]}},
    ]
    res = (await repo.buyers.aggregate(pipeline))[0]
    total = res["total"][0]["n"] if res["total"] else 0
    return {"items": [buyer_brief(b, b.get("_req") or {}) for b in res["items"]], **paginate_meta(total, page, page_size)}


@router.post("", status_code=201)
async def create_buyer(data: BuyerIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b, r = await insert_buyer(repo, data, prepare_buyer(data))
    return {"buyer": buyer_out(b), "requirements": [requirement_out(r)]}


@router.get("/{buyer_id}")
async def get_buyer(buyer_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    reqs = await repo.buyer_requirements.find({"buyer_id": b["_id"]}, sort=[("is_primary", -1), ("created_at", 1)], limit=50)
    followups = await repo.follow_ups.find({"related_id": b["_id"]}, sort=[("due_at", -1)], limit=20)
    return {"buyer": buyer_out(b), "requirements": [requirement_out(r) for r in reqs], "follow_ups": [followup_out(f) for f in followups]}


@router.patch("/{buyer_id}")
async def update_buyer(buyer_id: str, data: BuyerIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    previous = b.get("next_follow_up")
    check_requirement(data.requirement, "requirement.")
    req = requirement_doc(data.requirement)
    b = await repo.buyers.update(b["_id"], _buyer_doc(data))
    primary = await repo.buyer_requirements.find_one({"buyer_id": b["_id"], "is_primary": True})
    if primary:
        await repo.buyer_requirements.update(primary["_id"], req)
    else:
        await repo.buyer_requirements.insert({**req, "buyer_id": b["_id"], "is_primary": True})
    await _sync_follow_up(repo, b, previous)
    await log_activity(repo, "updated", "buyer", b["_id"], f"Updated buyer {b['full_name']}", {"name": b["full_name"]})
    reqs = await repo.buyer_requirements.find({"buyer_id": b["_id"]}, sort=[("is_primary", -1), ("created_at", 1)], limit=50)
    return {"buyer": buyer_out(b), "requirements": [requirement_out(r) for r in reqs]}


@router.delete("/{buyer_id}")
async def delete_buyer(buyer_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    await repo.buyer_requirements.delete_many({"buyer_id": b["_id"]})
    await repo.follow_ups.delete_many({"related_id": b["_id"]})
    await repo.buyers.delete(b["_id"])
    await log_activity(repo, "deleted", "buyer", None, f"Deleted buyer {b['full_name']}", {"name": b["full_name"]})
    return {"ok": True}


@router.get("/{buyer_id}/requirements")
async def list_requirements(buyer_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    reqs = await repo.buyer_requirements.find({"buyer_id": b["_id"]}, sort=[("is_primary", -1), ("created_at", 1)], limit=50)
    return {"items": [requirement_out(r) for r in reqs]}


@router.post("/{buyer_id}/requirements", status_code=201)
async def add_requirement(buyer_id: str, data: RequirementIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    if await repo.buyer_requirements.count({"buyer_id": b["_id"]}) >= 10:
        raise bad_request("A buyer can have at most 10 requirements", "LIMIT_REACHED", params={"limit": 10, "kind": "requirement"})
    check_requirement(data)
    r = await repo.buyer_requirements.insert({**requirement_doc(data), "buyer_id": b["_id"], "is_primary": False})
    await repo.buyers.update(b["_id"], {})
    return {"requirement": requirement_out(r)}


@router.patch("/{buyer_id}/requirements/{req_id}")
async def update_requirement(buyer_id: str, req_id: str, data: RequirementIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    r = await repo.buyer_requirements.get(req_id, "Requirement")
    if r["buyer_id"] != b["_id"]:
        raise bad_request("Requirement does not belong to this buyer")
    check_requirement(data)
    r = await repo.buyer_requirements.update(r["_id"], requirement_doc(data))
    return {"requirement": requirement_out(r)}


@router.delete("/{buyer_id}/requirements/{req_id}")
async def delete_requirement(buyer_id: str, req_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    r = await repo.buyer_requirements.get(req_id, "Requirement")
    if r["buyer_id"] != b["_id"]:
        raise bad_request("Requirement does not belong to this buyer")
    if r.get("is_primary"):
        raise bad_request("The primary requirement cannot be deleted; edit the buyer instead", "PRIMARY_REQUIREMENT")
    await repo.buyer_requirements.delete(r["_id"])
    return {"ok": True}


@router.get("/{buyer_id}/matches")
async def matches(buyer_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    b = await repo.buyers.get(buyer_id, "Buyer")
    reqs = await repo.buyer_requirements.find({"buyer_id": b["_id"]}, limit=10)
    return {"items": await match_properties(repo, reqs), "generated_at": utcnow().isoformat()}
