"""Deals & Reminders: selling a property (immediately or on a scheduled date) to a new or existing buyer.

Everything here is private to the signed-in agent: the agent id always comes from the session (AgentRepo), and the
administrator has no route to deals, prices, buyers or reminders.
"""
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import StringConstraints, model_validator

from app.core.errors import AppError
from app.dependencies.auth import Ctx, approved_agent
from app.repositories.owned import AgentRepo
from app.schemas.common import Strict
from app.schemas.records import BuyerIn
from app.services import deals as S
from app.utils.common import contains_regex, oid, paginate_meta, rupees_to_paise, utcnow

router = APIRouter(prefix="/deals", tags=["deals"])

Remarks = Annotated[str, StringConstraints(max_length=1000, strip_whitespace=True)] | None
Price = Annotated[str, StringConstraints(max_length=20, strip_whitespace=True)]


def _price(v: str | None, required: bool = True) -> int | None:
    p = rupees_to_paise(v) if v not in (None, "") else None
    if p is None and not required:
        return None
    if p is None or p <= 0:
        raise AppError(422, "PRICE_REQUIRED", "Enter the selling price",
                       details=[{"field": "price", "type": "missing", "params": {}, "message": "Required"}])
    return p


class DealIn(Strict):
    request_id: Annotated[str, StringConstraints(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9-]+$")] | None = None
    property_id: Annotated[str, StringConstraints(max_length=24)]
    sale_type: Literal["immediate", "scheduled"]
    scheduled_at: datetime | None = None
    price: Price
    remarks: Remarks = None
    buyer_mode: Literal["existing", "new"]
    buyer_id: Annotated[str, StringConstraints(max_length=24)] | None = None
    buyer: BuyerIn | None = None

    @model_validator(mode="after")
    def _check(self):
        if self.sale_type == "scheduled" and not self.scheduled_at:
            raise ValueError("scheduled_at is required for a scheduled sale")
        if self.buyer_mode == "existing" and not self.buyer_id:
            raise ValueError("Select a buyer")
        if self.buyer_mode == "new" and not self.buyer:
            raise ValueError("Enter the buyer details")
        return self

    @property
    def price_paise(self) -> int:
        return _price(self.price)


class DealEditIn(Strict):
    price: Price | None = None
    remarks: Remarks = None


class RescheduleIn(Strict):
    scheduled_at: datetime


class StatusIn(Strict):
    status: Literal["in_progress", "pending"]


class CancelIn(Strict):
    reason: Remarks = None


VIEWS = {
    "all": {}, "scheduled": {"status": "scheduled"}, "immediate": {"sale_type": "immediate"}, "closed": {"status": "closed"},
    "pending": {"status": {"$in": ["pending", "in_progress"]}}, "cancelled": {"status": "cancelled"},
}


async def _with_details(repo: AgentRepo, deals: list[dict]) -> list[dict]:
    """Current buyer contact details and the upcoming reminders, fetched in two queries for the whole page."""
    now = utcnow()
    ids = [d["_id"] for d in deals]
    buyer_ids = list({d["buyer_id"] for d in deals if d.get("buyer_id")})
    buyers = {b["_id"]: b for b in await repo.buyers.find({"_id": {"$in": buyer_ids}}, limit=1000, projection={"full_name": 1, "mobile": 1, "buyer_ref": 1})}
    rems: dict = {}
    for r in await repo.deal_reminders.find({"deal_id": {"$in": ids}, "state": {"$in": ["scheduled", "sending"]}}, sort=[("remind_at", 1)], limit=1000):
        rems.setdefault(r["deal_id"], []).append(r)
    return [S.deal_out(d, rems.get(d["_id"], []), buyers.get(d.get("buyer_id"), {}) if d.get("buyer_id") else None, now) for d in deals]


@router.get("")
async def list_deals(ctx: Ctx = Depends(approved_agent), view: str = Query("all", max_length=12), q: str | None = Query(None, max_length=100),
                     page: int = Query(1, ge=1, le=10000), page_size: int = Query(20, ge=1, le=100)):
    repo = AgentRepo(ctx.agent_id)
    f = dict(VIEWS.get(view, {}))
    if q:
        rx = contains_regex(q)
        f["$or"] = [{"deal_ref": rx}, {"property.ref": rx}, {"property.title": rx}, {"property.village": rx}, {"buyer.name": rx}, {"buyer.mobile": rx}, {"buyer.ref": rx}]
    total = await repo.deals.count(f)
    items = await repo.deals.find(f, sort=[("updated_at", -1)], skip=(page - 1) * page_size, limit=page_size)
    counts = {k: await repo.deals.count(v) for k, v in VIEWS.items()}
    now = utcnow()
    counts["reminders"] = await repo.deal_reminders.count({"state": {"$in": ["scheduled", "sending"]}})
    counts["due"] = await repo.deal_reminders.count({"state": {"$in": ["scheduled", "sending"]}, "remind_at": {"$lte": now}})
    return {"items": await _with_details(repo, items), "counts": counts, **paginate_meta(total, page, page_size)}


@router.get("/reminders")
async def list_reminders(ctx: Ctx = Depends(approved_agent), state: str = Query("upcoming", max_length=12),
                         page: int = Query(1, ge=1, le=10000), page_size: int = Query(20, ge=1, le=100)):
    repo = AgentRepo(ctx.agent_id)
    now = utcnow()
    f = {"upcoming": {"state": "scheduled", "remind_at": {"$gt": now}},
         "due": {"state": {"$in": ["scheduled", "sending"]}, "remind_at": {"$lte": now}},
         "sent": {"state": "sent"}, "cancelled": {"state": "cancelled"}}.get(state, {})
    total = await repo.deal_reminders.count(f)
    sort = [("remind_at", 1)] if state in ("upcoming", "due") else [("remind_at", -1)]
    rems = await repo.deal_reminders.find(f, sort=sort, skip=(page - 1) * page_size, limit=page_size)
    deals = {d["_id"]: d for d in await repo.deals.find({"_id": {"$in": list({r["deal_id"] for r in rems})}}, limit=1000)}
    detailed = {d["id"]: d for d in await _with_details(repo, list(deals.values()))}
    items = []
    for r in rems:
        out = S.reminder_out(r, now)
        d = detailed.get(str(r["deal_id"]))
        if d:
            out["deal"] = {k: d[k] for k in ("id", "deal_ref", "status", "property", "property_id", "buyer", "buyer_id", "scheduled_at", "price")}
        items.append(out)
    counts = {k: await repo.deal_reminders.count(v) for k, v in {
        "upcoming": {"state": "scheduled", "remind_at": {"$gt": now}}, "due": {"state": {"$in": ["scheduled", "sending"]}, "remind_at": {"$lte": now}},
        "sent": {"state": "sent"}, "cancelled": {"state": "cancelled"}}.items()}
    return {"items": items, "counts": counts, **paginate_meta(total, page, page_size)}


@router.post("", status_code=201)
async def create_deal(data: DealIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    price = data.price_paise  # validate before anything is written
    new_buyer = None
    if data.buyer_mode == "new":
        from app.api.v1.buyers import prepare_buyer
        try:
            req = prepare_buyer(data.buyer)
        except AppError as e:  # point field errors at the nested buyer form
            if e.details:
                e.details = [{**d, "field": f"buyer.{d['field']}"} for d in e.details]
            raise
        new_buyer = (data.buyer, req)
    else:
        oid(data.buyer_id, "Buyer")
    deal, created = await S.create_deal(repo, _DealArgs(data, price), new_buyer)
    return {"deal": (await _with_details(repo, [deal]))[0], "created": created}


class _DealArgs:
    """The validated request with the parsed price (keeps the service independent of the HTTP schema)."""

    def __init__(self, data: DealIn, price: int):
        self.request_id, self.property_id, self.sale_type = data.request_id, data.property_id, data.sale_type
        self.scheduled_at, self.remarks, self.buyer_id, self.price_paise = data.scheduled_at, data.remarks, data.buyer_id, price


@router.get("/{deal_id}")
async def get_deal(deal_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    d = await repo.deals.get(deal_id, "Deal")
    out = (await _with_details(repo, [d]))[0]
    all_rems = await repo.deal_reminders.find({"deal_id": d["_id"]}, sort=[("remind_at", -1)], limit=100)
    out["all_reminders"] = [S.reminder_out(r) for r in all_rems]
    hist = await repo.deal_status_history.find({"deal_id": d["_id"]}, sort=[("created_at", 1)], limit=100)
    out["history"] = [{"from": h.get("from_status"), "to": h.get("to_status"), "by": h.get("by"), "note": h.get("note"),
                       "at": h["created_at"].isoformat()} for h in hist]
    return {"deal": out}


@router.patch("/{deal_id}")
async def edit_deal(deal_id: str, data: DealEditIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    d = await S.edit(repo, oid(deal_id, "Deal"), _price(data.price, required=False) if data.price not in (None, "") else None, data.remarks)
    return {"deal": (await _with_details(repo, [d]))[0]}


@router.post("/{deal_id}/reschedule")
async def reschedule(deal_id: str, data: RescheduleIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    d = await S.reschedule(repo, oid(deal_id, "Deal"), data.scheduled_at)
    return {"deal": (await _with_details(repo, [d]))[0]}


@router.post("/{deal_id}/complete")
async def complete(deal_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    d = await S.complete(repo, oid(deal_id, "Deal"))
    return {"deal": (await _with_details(repo, [d]))[0]}


@router.post("/{deal_id}/status")
async def set_status(deal_id: str, data: StatusIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    d = await S.set_status(repo, oid(deal_id, "Deal"), data.status)
    return {"deal": (await _with_details(repo, [d]))[0]}


@router.post("/{deal_id}/cancel")
async def cancel(deal_id: str, data: CancelIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    d = await S.cancel(repo, oid(deal_id, "Deal"), data.reason)
    return {"deal": (await _with_details(repo, [d]))[0]}
