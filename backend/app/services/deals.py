"""Property sales (deals), their reminders and the property status they drive.

Consistency without a replica set (no multi-document transactions on a standalone MongoDB):
- A deal is inserted first. A unique partial index allows one live (not cancelled) deal per property, so two sale
  requests for the same property can never both succeed; the loser gets PROPERTY_ALREADY_SOLD / DEAL_EXISTS.
- An optional client `request_id` is unique per agent, so a retried request returns the deal it already created.
- Every later step (new buyer, property status, reminders) is undone if one of them fails, so a failed sale leaves
  no half-made deal, buyer or status behind.
- Status changes are conditional updates (`status` must still be one of the allowed previous states), so two clicks
  on "Mark as Sold" or "Cancel" cannot both apply.
- Reminders are claimed atomically by the scheduler and their notifications carry a unique dedupe key, so each stage
  is delivered at most once, even across restarts or several server processes.
"""
import logging
from datetime import timedelta

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.errors import AppError
from app.database.mongo import private_db
from app.models import constants as C
from app.repositories.owned import AgentRepo
from app.services.agent_events import log_activity
from app.utils.common import iso, paise_to_rupees_str, sid, utcnow

log = logging.getLogger("cre.deals")
STALE_CLAIM = timedelta(minutes=2)
OPEN = list(C.DEAL_OPEN_STATUSES)


def _money(p):
    return {"paise": p, "rupees": paise_to_rupees_str(p)} if p is not None else None


def location_of(p: dict) -> dict:
    return {k: p.get(k) for k in ("village", "mandal", "district", "state")}


# ---------------------------------------------------------------- output

def reminder_out(r: dict, now=None) -> dict:
    now = now or utcnow()
    state = r.get("state")
    view = "due" if state in ("scheduled", "sending") and r["remind_at"] <= now else ("upcoming" if state == "scheduled" else state)
    return {"id": sid(r["_id"]), "deal_id": sid(r["deal_id"]), "stage": r["stage"], "remind_at": iso(r["remind_at"]), "state": view,
            "sent_at": iso(r.get("sent_at")), "scheduled_at": iso(r.get("scheduled_at"))}


def deal_out(d: dict, reminders: list | None = None, buyer: dict | None = None, now=None) -> dict:
    b = buyer or {}
    snap = d.get("buyer") or {}
    out = {
        "id": sid(d["_id"]), "deal_ref": d.get("deal_ref"), "sale_type": d.get("sale_type"), "status": d.get("status"),
        "property_id": sid(d.get("property_id")), "property": d.get("property") or {},
        "buyer_id": sid(d.get("buyer_id")),
        "buyer": {"name": b.get("full_name") or snap.get("name"), "mobile": b.get("mobile") or snap.get("mobile"),
                  "ref": b.get("buyer_ref") or snap.get("ref"), "missing": bool(d.get("buyer_id")) and buyer is not None and not b},
        "price": _money(d.get("price_paise")), "remarks": d.get("remarks"),
        "scheduled_at": iso(d.get("scheduled_at")), "sold_at": iso(d.get("sold_at")), "cancelled_at": iso(d.get("cancelled_at")),
        "cancel_reason": d.get("cancel_reason"), "buyer_created": bool(d.get("buyer_created")),
        "overdue": d.get("status") in OPEN and d.get("scheduled_at") is not None and d["scheduled_at"] < (now or utcnow()),
        "created_at": iso(d.get("created_at")), "updated_at": iso(d.get("updated_at")),
    }
    if reminders is not None:
        out["reminders"] = [reminder_out(r, now) for r in reminders]
    return out


# ---------------------------------------------------------------- helpers

async def _history(repo: AgentRepo, deal: dict, from_: str | None, to: str, by: str = "agent", note: str | None = None, extra: dict | None = None):
    await repo.deal_status_history.insert({"deal_id": deal["_id"], "deal_ref": deal.get("deal_ref"), "property_id": deal.get("property_id"),
                                           "from_status": from_, "to_status": to, "by": by, "note": note, **(extra or {})})


def _publish(agent_id) -> None:
    from app.services.reminders import hub
    hub.publish(agent_id, {"type": "deals"})


async def _sync_property(repo: AgentRepo, deal: dict) -> None:
    """Property status follows the deal; a cancelled deal gives back the availability the property had before."""
    if deal["status"] == "cancelled":
        prev = deal.get("prev_property_status")
        status = prev if prev and prev not in C.DEAL_MANAGED_STATUSES else "available"
        await repo.properties.col.update_one({"_id": deal["property_id"], "agent_id": repo.agent_id, "deal_id": deal["_id"]},
                                             {"$set": {"status": status, "deal_id": None, "deal_status": None, "updated_at": utcnow()}})
        return
    await repo.properties.col.update_one({"_id": deal["property_id"], "agent_id": repo.agent_id},
                                         {"$set": {"status": C.DEAL_PROPERTY_STATUS[deal["status"]], "deal_id": deal["_id"],
                                                   "deal_status": deal["status"], "updated_at": utcnow()}})


async def _record_purchase(repo: AgentRepo, deal: dict) -> None:
    if not deal.get("buyer_id"):
        return
    entry = {"deal_id": deal["_id"], "deal_ref": deal.get("deal_ref"), "property_id": deal["property_id"],
             "property_ref": (deal.get("property") or {}).get("ref"), "price_paise": deal.get("price_paise"), "sold_at": deal.get("sold_at")}
    await repo.buyers.col.update_one({"_id": deal["buyer_id"], "agent_id": repo.agent_id, "purchases.deal_id": {"$ne": deal["_id"]}},
                                     {"$push": {"purchases": entry}, "$set": {"status": "purchased", "updated_at": utcnow()}})


async def cancel_reminders(repo: AgentRepo, deal_id) -> int:
    return await repo.deal_reminders.update_many({"deal_id": deal_id, "state": {"$in": ["scheduled", "sending"]}},
                                                 {"$set": {"state": "cancelled", "cancelled_at": utcnow(), "updated_at": utcnow()}})


async def create_reminders(repo: AgentRepo, deal: dict, now=None) -> list[dict]:
    """One week before, one day before and at the scheduled time; stages already in the past are skipped."""
    now = now or utcnow()
    seq = deal.get("schedule_seq", 0)
    out = []
    for stage, minutes in C.DEAL_REMINDER_STAGES.items():
        at = deal["scheduled_at"] - timedelta(minutes=minutes)
        if at <= now:
            continue
        try:
            out.append(await repo.deal_reminders.insert({"deal_id": deal["_id"], "property_id": deal["property_id"], "buyer_id": deal.get("buyer_id"),
                                                         "stage": stage, "seq": seq, "remind_at": at, "scheduled_at": deal["scheduled_at"],
                                                         "state": "scheduled"}))
        except DuplicateKeyError:
            pass  # this stage of this schedule already exists
    return out


def _future(dt, now=None):
    from datetime import timezone
    dt = (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).replace(microsecond=0)
    if dt <= (now or utcnow()):
        raise AppError(422, "SCHEDULE_IN_PAST", "Choose a future date and time for the sale",
                       details=[{"field": "scheduled_at", "type": "past", "params": {}, "message": "Must be in the future"}])
    return dt


# ---------------------------------------------------------------- create

async def create_deal(repo: AgentRepo, data, new_buyer=None) -> tuple[dict, bool]:
    """Returns (deal, created). `new_buyer` is (BuyerIn, requirement_doc) for Sell > New Buyer."""
    from app.api.v1.buyers import insert_buyer
    now = utcnow()
    if data.request_id:
        done = await repo.deals.find_one({"request_id": data.request_id})
        if done:
            return done, False
    prop = await repo.properties.get(data.property_id, "Property")
    if prop.get("is_draft"):
        raise AppError(409, "PROPERTY_NOT_SELLABLE", "Complete this draft property before selling it")
    if prop.get("status") == "withdrawn":
        raise AppError(409, "PROPERTY_NOT_SELLABLE", "A withdrawn property cannot be sold")
    if prop.get("status") == "sold":
        raise AppError(409, "PROPERTY_ALREADY_SOLD", "This property is already sold")
    if await repo.deals.count({"property_id": prop["_id"], "live": True}):
        raise AppError(409, "DEAL_EXISTS", "This property already has an open deal")

    buyer = None
    if new_buyer is None:
        buyer = await repo.buyers.get(data.buyer_id, "Buyer")
    else:
        from app.utils.common import normalize_mobile
        dup = await repo.buyers.find_one({"mobile": normalize_mobile(new_buyer[0].mobile)})
        if dup:
            raise AppError(409, "BUYER_EXISTS", "A buyer with this mobile number already exists. Choose Existing Buyer instead.",
                           params={"name": dup["full_name"], "ref": dup.get("buyer_ref") or "", "buyer_id": str(dup["_id"])})

    immediate = data.sale_type == "immediate"
    scheduled_at = None if immediate else _future(data.scheduled_at, now)
    doc = {
        "deal_ref": await repo.next_ref("deal", "DL", width=4), "sale_type": data.sale_type, "status": "closed" if immediate else "scheduled",
        "live": True, "property_id": prop["_id"],
        "property": {"ref": prop.get("property_ref"), "title": prop.get("title"), "category": prop.get("category"), **location_of(prop)},
        "prev_property_status": prop.get("status") or "available", "price_paise": data.price_paise, "remarks": data.remarks,
        "scheduled_at": scheduled_at, "sold_at": now if immediate else None, "schedule_seq": 0,
        "buyer_id": buyer["_id"] if buyer else None,
        "buyer": {"name": buyer["full_name"], "mobile": buyer.get("mobile"), "ref": buyer.get("buyer_ref")} if buyer else None,
    }
    if data.request_id:
        doc["request_id"] = data.request_id
    try:
        deal = await repo.deals.insert(doc)  # claims the property (unique live deal per property)
    except DuplicateKeyError as e:
        if data.request_id and "request" in str(e):
            return await repo.deals.find_one({"request_id": data.request_id}), False
        raise AppError(409, "DEAL_EXISTS", "This property already has an open deal")

    created_buyer = None
    try:
        if new_buyer is not None:
            created_buyer, _ = await insert_buyer(repo, new_buyer[0], new_buyer[1])
            deal = await repo.deals.update(deal["_id"], {"buyer_id": created_buyer["_id"], "buyer_created": True,
                                                         "buyer": {"name": created_buyer["full_name"], "mobile": created_buyer.get("mobile"),
                                                                   "ref": created_buyer.get("buyer_ref")}})
        claimed = await repo.properties.col.find_one_and_update(
            {"_id": prop["_id"], "agent_id": repo.agent_id, "is_draft": {"$ne": True}, "status": {"$nin": ["sold", "withdrawn"]}},
            {"$set": {"status": C.DEAL_PROPERTY_STATUS[deal["status"]], "deal_id": deal["_id"], "deal_status": deal["status"], "updated_at": utcnow()}},
            return_document=ReturnDocument.AFTER)
        if not claimed:
            raise AppError(409, "PROPERTY_ALREADY_SOLD", "This property is already sold")
        await _history(repo, deal, None, deal["status"], note=data.sale_type)
        if immediate:
            await _record_purchase(repo, deal)
        else:
            await create_reminders(repo, deal, now)
    except Exception:
        # undo everything this request made, so the property can be sold again
        await repo.deal_reminders.delete_many({"deal_id": deal["_id"]})
        await repo.deal_status_history.delete_many({"deal_id": deal["_id"]})
        await repo.properties.col.update_one({"_id": prop["_id"], "agent_id": repo.agent_id, "deal_id": deal["_id"]},
                                             {"$set": {"status": prop.get("status") or "available", "deal_id": None, "deal_status": None}})
        if created_buyer:
            await repo.buyer_requirements.delete_many({"buyer_id": created_buyer["_id"]})
            await repo.follow_ups.delete_many({"related_id": created_buyer["_id"]})
            await repo.buyers.delete(created_buyer["_id"])
        await repo.deals.delete(deal["_id"])
        raise
    label = "sold" if immediate else "scheduled"
    await log_activity(repo, label, "deal", deal["_id"], f"{deal['deal_ref']}: {prop.get('property_ref')}",
                       {"name": deal["deal_ref"], "ref": prop.get("property_ref")})
    _publish(repo.agent_id)
    return deal, True


# ---------------------------------------------------------------- changes

async def _move(repo: AgentRepo, deal_id, allowed: list[str], set_: dict, by: str = "agent", note: str | None = None) -> dict:
    """Conditional status change: applies only if the deal is still in one of `allowed` (stops double actions)."""
    before = await repo.deals.get(deal_id, "Deal")
    after = await repo.deals.col.find_one_and_update(
        {"_id": before["_id"], "agent_id": repo.agent_id, "status": {"$in": allowed}},
        {"$set": {**set_, "updated_at": utcnow()}}, return_document=ReturnDocument.AFTER)
    if not after:
        raise AppError(409, "DEAL_STATE_CHANGED", "This deal was already updated. Refresh to see its current status.",
                       params={"status": before.get("status")})
    if after["status"] != before["status"]:
        await _history(repo, after, before["status"], after["status"], by=by, note=note)
    return after


async def complete(repo: AgentRepo, deal_id) -> dict:
    deal = await _move(repo, deal_id, OPEN, {"status": "closed", "sold_at": utcnow()})
    await cancel_reminders(repo, deal["_id"])
    await _sync_property(repo, deal)
    await _record_purchase(repo, deal)
    await log_activity(repo, "sold", "deal", deal["_id"], f"{deal['deal_ref']} sold", {"name": deal["deal_ref"], "ref": (deal.get("property") or {}).get("ref")})
    _publish(repo.agent_id)
    return deal


async def set_status(repo: AgentRepo, deal_id, status: str) -> dict:
    deal = await _move(repo, deal_id, OPEN, {"status": status})
    await _sync_property(repo, deal)
    _publish(repo.agent_id)
    return deal


async def reschedule(repo: AgentRepo, deal_id, when) -> dict:
    now = utcnow()
    when = _future(when, now)
    current = await repo.deals.get(deal_id, "Deal")
    deal = await _move(repo, deal_id, OPEN, {"status": "scheduled", "sale_type": "scheduled", "scheduled_at": when,
                                             "schedule_seq": int(current.get("schedule_seq", 0)) + 1}, note="rescheduled")
    if deal["status"] == current["status"]:
        await _history(repo, deal, current["status"], deal["status"], note="rescheduled",
                       extra={"from_scheduled_at": current.get("scheduled_at"), "to_scheduled_at": when})
    await cancel_reminders(repo, deal["_id"])
    await create_reminders(repo, deal, now)
    await _sync_property(repo, deal)
    _publish(repo.agent_id)
    return deal


async def cancel(repo: AgentRepo, deal_id, reason: str | None) -> dict:
    deal = await _move(repo, deal_id, OPEN, {"status": "cancelled", "live": False, "cancelled_at": utcnow(), "cancel_reason": reason}, note=reason)
    await cancel_reminders(repo, deal["_id"])
    await _sync_property(repo, deal)
    await log_activity(repo, "cancelled", "deal", deal["_id"], f"{deal['deal_ref']} cancelled", {"name": deal["deal_ref"], "ref": (deal.get("property") or {}).get("ref")})
    _publish(repo.agent_id)
    return deal


async def edit(repo: AgentRepo, deal_id, price_paise: int | None, remarks: str | None) -> dict:
    deal = await repo.deals.get(deal_id, "Deal")
    if deal["status"] == "cancelled":
        raise AppError(409, "DEAL_STATE_CHANGED", "A cancelled deal cannot be edited", params={"status": "cancelled"})
    upd = {"remarks": remarks}
    if price_paise is not None:
        upd["price_paise"] = price_paise
    deal = await repo.deals.update(deal["_id"], upd)
    if deal["status"] == "closed" and deal.get("buyer_id"):  # keep the buyer's purchase history in step
        await repo.buyers.col.update_one({"_id": deal["buyer_id"], "agent_id": repo.agent_id, "purchases.deal_id": deal["_id"]},
                                         {"$set": {"purchases.$.price_paise": deal.get("price_paise")}})
    _publish(repo.agent_id)
    return deal


# ---------------------------------------------------------------- scheduler (all agents)

PUSH = {"en": {"title": "Sale reminder", "week": "Sale in one week", "day": "Sale tomorrow", "at_time": "Sale time now", "due": "Sale past due"},
        "te": {"title": "అమ్మకం రిమైండర్", "week": "ఒక వారంలో అమ్మకం", "day": "రేపు అమ్మకం", "at_time": "ఇప్పుడు అమ్మకం సమయం", "due": "అమ్మకం గడువు దాటింది"}}


async def _deliver(db, r: dict, deal: dict) -> bool:
    from app.services import reminders as R
    agent_id = r["agent_id"]
    profile = await db.agent_profiles.find_one({"agent_id": agent_id}, {"preferences": 1})
    prefs = ((profile or {}).get("preferences") or {}).get("notifications") or {}
    if not prefs.get("follow_up_reminders", True):
        return False
    prop = deal.get("property") or {}
    buyer = await db.buyers.find_one({"_id": deal.get("buyer_id"), "agent_id": agent_id}, {"full_name": 1}) if deal.get("buyer_id") else None
    doc = {"agent_id": agent_id, "kind": "deal_reminder", "title": "Sale reminder",
           "message": f"{deal.get('deal_ref')} · {prop.get('ref')}", "link": f"/deals?open={deal['_id']}", "deal_id": deal["_id"],
           "read": False, "created_at": utcnow(), "updated_at": utcnow(),
           "params": {"stage": r["stage"], "deal_ref": deal.get("deal_ref"), "property_ref": prop.get("ref") or "",
                      "buyer_name": (buyer or {}).get("full_name") or (deal.get("buyer") or {}).get("name") or "",
                      "due_at": deal["scheduled_at"].isoformat()},
           "dedupe_key": f"deal:{deal['_id']}:{r['seq']}:{r['stage']}"}
    try:
        await db.notifications.insert_one(doc)
    except DuplicateKeyError:
        return False
    R.hub.publish(agent_id, {"type": "notification", "kind": "deal_reminder", "deal_id": str(deal["_id"])})
    lang = await R._language(agent_id)
    T = PUSH.get(lang, PUSH["en"])
    # no buyer names or prices: the notification can show on a locked screen
    await R.push_to_agent(agent_id, {"title": T["title"], "body": f"{T[r['stage']]}\n{prop.get('ref') or ''} · {R._ist(deal['scheduled_at'])} IST",
                                     "url": f"/deals?open={deal['_id']}", "tag": f"deal-{deal['_id']}-{r['stage']}", "urgent": r["stage"] != "week"})
    return True


async def run_once(now=None) -> int:
    db = private_db()
    now = now or utcnow()
    delivered = 0
    await db.deal_reminders.update_many({"state": "sending", "claimed_at": {"$lt": now - STALE_CLAIM}}, {"$set": {"state": "scheduled"}})
    for _ in range(200):
        r = await db.deal_reminders.find_one_and_update({"state": "scheduled", "remind_at": {"$lte": now}},
                                                        {"$set": {"state": "sending", "claimed_at": now}}, sort=[("remind_at", 1)],
                                                        return_document=ReturnDocument.AFTER)
        if not r:
            break
        deal = await db.deals.find_one({"_id": r["deal_id"], "agent_id": r["agent_id"]})
        if not deal or deal.get("status") not in OPEN or deal.get("schedule_seq", 0) != r.get("seq"):
            await db.deal_reminders.update_one({"_id": r["_id"]}, {"$set": {"state": "cancelled", "cancelled_at": now}})
            continue
        try:
            if await _deliver(db, r, deal):
                delivered += 1
        finally:
            await db.deal_reminders.update_one({"_id": r["_id"], "state": "sending"}, {"$set": {"state": "sent", "sent_at": utcnow()}})
    # a scheduled sale whose time has passed without confirmation becomes Pending (property: Pending Sale); never Sold
    for _ in range(200):
        d = await db.deals.find_one_and_update({"status": "scheduled", "scheduled_at": {"$lte": now}},
                                               {"$set": {"status": "pending", "updated_at": now}}, sort=[("scheduled_at", 1)],
                                               return_document=ReturnDocument.AFTER)
        if not d:
            break
        repo = AgentRepo(d["agent_id"])
        await _history(repo, d, "scheduled", "pending", by="system", note="overdue")
        await _sync_property(repo, d)
        _publish(d["agent_id"])
    return delivered
