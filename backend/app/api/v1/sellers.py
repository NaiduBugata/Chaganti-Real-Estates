from datetime import date, datetime, time, timezone

from fastapi import APIRouter, Depends, Query

from app.dependencies.auth import Ctx, approved_agent
from app.models import constants as C
from app.repositories.owned import AgentRepo
from bson import ObjectId

from app.core.errors import AppError
from app.schemas.common import Strict
from app.schemas.records import PropertyIn, SellerIn
from app.services.agent_events import log_activity
from app.services.property_service import build_property_doc, delete_property_cascade, insert_property, property_filters, parse_facings
from app.services.serializers import property_brief, property_out, seller_brief, seller_out
from app.utils.common import contains_regex, oid, paginate_meta

router = APIRouter(prefix="/sellers", tags=["sellers"])

SORTS = {
    "newest": {"created_at": -1}, "oldest": {"created_at": 1}, "price_asc": {"_price": 1, "created_at": -1},
    "price_desc": {"_price": -1, "created_at": -1}, "name_asc": {"name_lower": 1}, "updated": {"updated_at": -1},
}


def _day(d: date | None, end=False):
    if not d:
        return None
    return datetime.combine(d, time.max if end else time.min, tzinfo=timezone.utc)


@router.get("")
async def list_sellers(
    ctx: Ctx = Depends(approved_agent),
    q: str | None = Query(None, max_length=100),
    category: str | None = Query(None, max_length=40),
    state: str | None = Query(None, max_length=80), district: str | None = Query(None, max_length=80),
    mandal: str | None = Query(None, max_length=80), village: str | None = Query(None, max_length=80),
    min_price: float | None = Query(None, ge=0), max_price: float | None = Query(None, ge=0),
    min_area: float | None = Query(None, ge=0), max_area: float | None = Query(None, ge=0),
    area_unit: str | None = Query(None, max_length=10), facing: str | None = Query(None, max_length=200),
    max_road_distance: float | None = Query(None, ge=0), road_distance_unit: str | None = Query(None, max_length=4), road_access: str | None = Query(None, max_length=10),
    negotiable: bool | None = None, property_status: str | None = Query(None, max_length=30),
    seller_status: str | None = Query(None, max_length=30),
    created_from: date | None = None, created_to: date | None = None,
    sort: str = Query("newest", max_length=20),
    page: int = Query(1, ge=1, le=10000), page_size: int = Query(10, ge=1, le=100),
):
    repo = AgentRepo(ctx.agent_id)
    if category and category not in C.PROPERTY_CATEGORIES:
        category = None
    if area_unit and area_unit not in C.AREA_UNITS:
        area_unit = None
    match: dict = {"agent_id": ctx.agent_id}
    if q:
        rx = contains_regex(q)
        match["$or"] = [{"full_name": rx}, {"mobile": rx}, {"seller_ref": rx}]
    if seller_status in C.SELLER_STATUSES:
        match["status"] = seller_status
    created = {}
    if created_from:
        created["$gte"] = _day(created_from)
    if created_to:
        created["$lte"] = _day(created_to, end=True)
    if created:
        match["created_at"] = created
    pf = property_filters({"category": category, "state": state, "district": district, "mandal": mandal, "village": village,
                           "min_price": min_price, "max_price": max_price, "min_area": min_area, "max_area": max_area,
                           "area_unit": area_unit, "facing": parse_facings(facing), "max_road_distance": max_road_distance,
                           "road_distance_unit": road_distance_unit if road_distance_unit in C.DISTANCE_UNITS else None,
                           "road_access": road_access if road_access in C.ROAD_ACCESS else None, "negotiable": negotiable,
                           "property_status": property_status if property_status in C.PROPERTY_STATUSES else None})
    pipeline = [
        {"$match": match},
        repo.properties.lookup("properties", "_id", "seller_id", "props", [{"$match": pf}, {"$sort": {"created_at": -1}}, {"$limit": 50}]),
    ]
    if pf:
        pipeline.append({"$match": {"props.0": {"$exists": True}}})
    pipeline += [
        {"$addFields": {"_price": {"$min": "$props.total_price_paise"}, "_count": {"$size": "$props"}, "_primary": {"$first": "$props"}}},
        {"$sort": SORTS.get(sort, SORTS["newest"])},
        {"$facet": {"items": [{"$skip": (page - 1) * page_size}, {"$limit": page_size}, {"$project": {"props": 0}}], "total": [{"$count": "n"}]}},
    ]
    res = (await repo.sellers.aggregate(pipeline))[0]
    total = res["total"][0]["n"] if res["total"] else 0
    items = []
    for s in res["items"]:
        b = seller_brief(s)
        b["property"] = property_brief(s.get("_primary"))
        b["property_count"] = s.get("_count", 0)
        items.append(b)
    return {"items": items, **paginate_meta(total, page, page_size)}


@router.post("", status_code=201)
async def create_seller(data: SellerIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    doc = data.model_dump()
    doc.update(name_lower=data.full_name.lower(), seller_ref=await repo.next_ref("seller", "SL"))
    s = await repo.sellers.insert(doc)
    await log_activity(repo, "created", "seller", s["_id"], f"Added seller {s['full_name']}", {"name": s["full_name"]})
    return {"seller": seller_out(s)}


class SellerWithPropertyIn(Strict):
    seller: SellerIn
    property: PropertyIn


@router.post("/with-property", status_code=201)
async def create_seller_with_property(data: SellerWithPropertyIn, ctx: Ctx = Depends(approved_agent)):
    """Add Seller: the seller and their first property in one request.

    The property is fully validated before anything is written, and the seller is removed again if storing the
    property fails, so a failed save never leaves a half-created seller behind.
    """
    repo = AgentRepo(ctx.agent_id)
    dup = await repo.sellers.find_one({"mobile": data.seller.mobile})
    if dup:
        raise AppError(409, "SELLER_EXISTS", "You already have a seller with this mobile number",
                       params={"seller_id": str(dup["_id"]), "name": dup["full_name"]},
                       details=[{"field": "seller.mobile", "type": "duplicate", "params": {}, "message": "Already exists"}])
    prop = data.property.model_copy(update={"seller_id": None, "new_seller": None})
    doc = await build_property_doc(repo, prop, seller_id=ObjectId())  # validation only; replaced below
    sdoc = data.seller.model_dump()
    sdoc.update(name_lower=data.seller.full_name.lower(), seller_ref=await repo.next_ref("seller", "SL"))
    s = await repo.sellers.insert(sdoc)
    try:
        doc["seller_id"] = s["_id"]
        p = await insert_property(repo, doc, prop.category)
    except Exception:
        await repo.sellers.delete(s["_id"])
        raise
    await log_activity(repo, "created", "seller", s["_id"], f"Added seller {s['full_name']}", {"name": s["full_name"]})
    return {"seller": seller_out(s), "property": property_out(p)}


@router.get("/{seller_id}")
async def get_seller(seller_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    s = await repo.sellers.get(seller_id, "Seller")
    props = await repo.properties.find({"seller_id": s["_id"]}, sort=[("created_at", -1)], limit=200)
    followups = await repo.follow_ups.find({"related_id": s["_id"]}, sort=[("due_at", -1)], limit=20)
    from app.services.serializers import followup_out
    return {"seller": seller_out(s), "properties": [property_brief(p) for p in props], "follow_ups": [followup_out(f) for f in followups]}


@router.patch("/{seller_id}")
async def update_seller(seller_id: str, data: SellerIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    s = await repo.sellers.get(seller_id, "Seller")
    doc = data.model_dump()
    doc["name_lower"] = data.full_name.lower()
    s = await repo.sellers.update(s["_id"], doc)
    await log_activity(repo, "updated", "seller", s["_id"], f"Updated seller {s['full_name']}", {"name": s["full_name"]})
    return {"seller": seller_out(s)}


@router.delete("/{seller_id}")
async def delete_seller(seller_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    s = await repo.sellers.get(seller_id, "Seller")
    props = await repo.properties.find({"seller_id": s["_id"]}, limit=1000, projection={"_id": 1})
    for p in props:
        await delete_property_cascade(repo, p["_id"])
    await repo.follow_ups.delete_many({"related_id": s["_id"]})
    await repo.sellers.delete(s["_id"])
    await log_activity(repo, "deleted", "seller", None, f"Deleted seller {s['full_name']} and {len(props)} propert{'y' if len(props) == 1 else 'ies'}", {"name": s["full_name"], "count": len(props)})
    return {"ok": True, "deleted_properties": len(props)}


@router.get("/{seller_id}/properties")
async def seller_properties(seller_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    s = await repo.sellers.get(seller_id, "Seller")
    props = await repo.properties.find({"seller_id": s["_id"]}, sort=[("created_at", -1)], limit=200)
    return {"items": [property_brief(p) for p in props]}


_ = oid
