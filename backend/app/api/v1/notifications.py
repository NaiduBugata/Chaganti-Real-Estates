import asyncio
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, ConfigDict, StringConstraints

from app.core.config import get_settings
from app.database.mongo import private_db
from app.services import reminders

from app.core.errors import bad_request
from app.dependencies.auth import Ctx, approved_agent, current_agent
from app.models import constants as C
from app.repositories.owned import AgentRepo
from app.schemas.records import FollowUpIn
from app.services.agent_events import log_activity, sync_agent
from app.services.contacts import callable_number, contact_out, refresh_contacts
from app.services.serializers import followup_out
from app.utils.common import iso, normalize_mobile, oid, oid_or_none, paginate_meta, sid, utcnow

router = APIRouter(tags=["notifications"])


def _n(n, contacts=None):
    return {"id": sid(n["_id"]), "kind": n["kind"], "title": n["title"], "message": n["message"], "link": n.get("link"),
            "params": n.get("params") or {}, "read": n.get("read", False), "created_at": iso(n["created_at"]),
            "follow_up_id": sid(n.get("follow_up_id")), "contact": (contacts or {}).get(n.get("follow_up_id"))}


FU_NOTIFICATION_KINDS = ("follow_up_reminder", "follow_up_overdue")


async def _notification_contacts(repo: AgentRepo, items: list[dict]) -> dict:
    """Current buyer/seller contact (name, mobile, tel) of each follow-up reminder, read from the agent's own records."""
    ids = list({n["follow_up_id"] for n in items if n.get("kind") in FU_NOTIFICATION_KINDS and n.get("follow_up_id")})
    if not ids:
        return {}
    fus = await repo.follow_ups.find({"_id": {"$in": ids}, "related_type": {"$in": ["buyer", "seller"]}}, limit=len(ids),
                                     projection={"related_type": 1, "related_id": 1, "title": 1, "due_at": 1, "status": 1})
    await refresh_contacts(repo, fus)
    return {f["_id"]: c for f in fus if (c := contact_out(f))}


@router.get("/notifications")
async def list_notifications(ctx: Ctx = Depends(current_agent), unread_only: bool = False,
                             page: int = Query(1, ge=1, le=1000), page_size: int = Query(20, ge=1, le=100)):
    repo = AgentRepo(ctx.agent_id)
    await reminders.catch_up()  # creates due reminders now, even when the platform cron runs rarely
    await sync_agent(repo, ctx.user if ctx.user["status"] == "approved" else None)
    f = {"read": False} if unread_only else {}
    total = await repo.notifications.count(f)
    items = await repo.notifications.find(f, sort=[("created_at", -1)], skip=(page - 1) * page_size, limit=page_size)
    unread = await repo.notifications.count({"read": False})
    contacts = await _notification_contacts(repo, items)
    return {"items": [_n(n, contacts) for n in items], "unread": unread, **paginate_meta(total, page, page_size)}


@router.get("/notifications/device-reminders")
async def device_reminders(ctx: Ctx = Depends(approved_agent)):
    """Upcoming follow-up and sale reminders for the phone to schedule as native notifications, so they fire on time
    even when the app is closed. Empty when the agent turned reminders off. Read-only."""
    repo = AgentRepo(ctx.agent_id)
    now = utcnow()
    profile = await private_db().agent_profiles.find_one({"agent_id": ctx.agent_id}, {"preferences": 1})
    prefs = ((profile or {}).get("preferences") or {}).get("notifications") or {}
    if not prefs.get("follow_up_reminders", True):
        return {"follow_ups": [], "deals": [], "enabled": False}
    horizon = now + timedelta(days=30)
    fus = await repo.follow_ups.find({"status": "pending", "reminder_state": "scheduled", "remind_at": {"$gt": now - timedelta(minutes=2), "$lte": horizon}},
                                     sort=[("remind_at", 1)], limit=200)
    out_f = [{"id": sid(f["_id"]), "seq": f.get("reminder_seq", 0), "title": f.get("title") or "", "contact_name": f.get("related_name") or "",
              "due_at": iso(f["due_at"]), "remind_at": iso(f["remind_at"])} for f in fus]
    drs = await repo.deal_reminders.find({"state": "scheduled", "remind_at": {"$gt": now - timedelta(minutes=2), "$lte": horizon}},
                                         sort=[("remind_at", 1)], limit=200)
    deal_ids = list({r["deal_id"] for r in drs})
    deals = {d["_id"]: d for d in await repo.deals.find({"_id": {"$in": deal_ids}})} if deal_ids else {}
    out_d = [{"id": sid(r["_id"]), "deal_id": sid(r["deal_id"]), "stage": r["stage"], "deal_ref": (deals.get(r["deal_id"]) or {}).get("deal_ref") or "",
              "scheduled_at": iso(r.get("scheduled_at")), "remind_at": iso(r["remind_at"])}
             for r in drs if (deals.get(r["deal_id"]) or {}).get("status") == "scheduled"]
    return {"follow_ups": out_f, "deals": out_d, "enabled": True}


@router.post("/notifications/{notification_id}/read")
async def mark_read(notification_id: str, ctx: Ctx = Depends(current_agent)):
    repo = AgentRepo(ctx.agent_id)
    await repo.notifications.update_many({"_id": oid(notification_id, "Notification")}, {"$set": {"read": True}})
    return {"ok": True, "unread": await repo.notifications.count({"read": False})}


@router.post("/notifications/read-all")
async def mark_all_read(ctx: Ctx = Depends(current_agent)):
    repo = AgentRepo(ctx.agent_id)
    await repo.notifications.update_many({"read": False}, {"$set": {"read": True}})
    return {"ok": True, "unread": 0}


@router.delete("/notifications/{notification_id}")
async def delete_notification(notification_id: str, ctx: Ctx = Depends(current_agent)):
    repo = AgentRepo(ctx.agent_id)
    await repo.notifications.delete(oid(notification_id, "Notification"))
    return {"ok": True}


# ---------------- live updates and Web Push ----------------

@router.get("/notifications/stream")
async def notification_stream(request: Request, ctx: Ctx = Depends(current_agent)):
    """Server-Sent Events: tells the open app when a reminder arrives, so the bell updates without waiting."""
    if get_settings().serverless:
        # Serverless functions cannot hold a connection open for long; 204 tells the browser not to reconnect,
        # and the bell refreshes on its regular timer and when the window regains focus.
        return Response(status_code=204)
    agent_id = ctx.agent_id
    q = reminders.hub.subscribe(agent_id)

    async def events():
        started = utcnow()
        try:
            yield "retry: 5000\n\n"
            while not await request.is_disconnected():
                if utcnow() - started > timedelta(minutes=30):
                    break  # the browser reconnects, which re-checks the sign-in
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=20)
                    yield f"event: notification\ndata: {json.dumps(ev)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            reminders.hub.unsubscribe(agent_id, q)

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@router.get("/push/config")
async def push_config(ctx: Ctx = Depends(current_agent)):
    s = get_settings()
    count = await AgentRepo(ctx.agent_id).push_subscriptions.count()
    return {"enabled": reminders.push_enabled(), "problem": reminders.push_problem(),
            "public_key": s.VAPID_PUBLIC_KEY if reminders.push_enabled() else None, "subscriptions": count}


class PushKeys(BaseModel):
    model_config = ConfigDict(extra="forbid")
    p256dh: Annotated[str, StringConstraints(min_length=20, max_length=200)]
    auth: Annotated[str, StringConstraints(min_length=8, max_length=100)]


class PushSubIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    endpoint: Annotated[str, StringConstraints(min_length=20, max_length=1000, pattern=r"^https://")]
    keys: PushKeys


@router.post("/push/subscribe")
async def push_subscribe(data: PushSubIn, request: Request, ctx: Ctx = Depends(current_agent)):
    """Saves this browser's push subscription for the signed-in agent only."""
    if not reminders.push_enabled():
        raise bad_request("Browser notifications are not set up on this server", "PUSH_NOT_CONFIGURED")
    db = private_db()
    await db.push_subscriptions.update_one(
        {"agent_id": ctx.agent_id, "endpoint": data.endpoint},
        {"$set": {"keys": data.keys.model_dump(), "user_agent": (request.headers.get("user-agent") or "")[:200], "updated_at": utcnow()},
         "$setOnInsert": {"agent_id": ctx.agent_id, "endpoint": data.endpoint, "created_at": utcnow()}}, upsert=True)
    return {"ok": True}


class PushUnsubIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    endpoint: Annotated[str, StringConstraints(max_length=1000)]


@router.post("/push/unsubscribe")
async def push_unsubscribe(data: PushUnsubIn, ctx: Ctx = Depends(current_agent)):
    await private_db().push_subscriptions.delete_one({"agent_id": ctx.agent_id, "endpoint": data.endpoint})
    return {"ok": True}


@router.post("/push/test")
async def push_test(ctx: Ctx = Depends(current_agent)):
    """Sends a test desktop notification to this agent's own browsers and reports what the push services said."""
    if not reminders.push_enabled():
        raise bad_request("Browser notifications are not set up on this server", "PUSH_NOT_CONFIGURED", params={"reason": reminders.push_problem()})
    lang = await reminders._language(ctx.agent_id)
    T = reminders.PUSH_TEXT.get(lang, reminders.PUSH_TEXT["en"])
    res = await reminders.push_to_agent(ctx.agent_id, {"title": T["test"], "body": T["test_body"], "url": "/settings", "tag": "test", "urgent": True})
    return {**res, "subscriptions": await AgentRepo(ctx.agent_id).push_subscriptions.count()}


# ---------------- follow-ups ----------------

async def _related(repo: AgentRepo, data: FollowUpIn) -> dict:
    """Related record (always looked up in the agent's own data): name, mobile and reference for display."""
    if data.related_type == "other":  # typed in by hand: stored on the follow-up only
        return {"related_type": "other", "related_id": None, "related_name": data.contact_name,
                "related_mobile": normalize_mobile(data.contact_mobile), "related_ref": None}
    if data.related_type == "none" or not data.related_id:
        return {"related_type": "none", "related_id": None, "related_name": None, "related_mobile": None, "related_ref": None}
    rid = oid_or_none(data.related_id)
    if data.related_type == "property":
        p = await repo.properties.find_one({"_id": rid}, {"title": 1, "property_ref": 1, "seller_id": 1})
        if not p:
            raise bad_request("Selected property was not found", "INVALID_RELATED", params={"type": "property"})
        seller = await repo.sellers.find_one({"_id": p.get("seller_id")}, {"mobile": 1}) if p.get("seller_id") else None
        return {"related_type": "property", "related_id": rid, "related_name": p.get("title") or p.get("property_ref"),
                "related_mobile": (seller or {}).get("mobile"), "related_ref": p.get("property_ref")}
    col = repo.buyers if data.related_type == "buyer" else repo.sellers
    doc = await col.find_one({"_id": rid}, {"full_name": 1, "mobile": 1, "buyer_ref": 1, "seller_ref": 1})
    if not doc:
        raise bad_request(f"Selected {data.related_type} was not found", "INVALID_RELATED", params={"type": data.related_type})
    return {"related_type": data.related_type, "related_id": rid, "related_name": doc["full_name"], "related_mobile": doc.get("mobile"),
            "related_ref": doc.get("buyer_ref") or doc.get("seller_ref")}


def _ist_day_start(now):
    ist = now + reminders.IST
    return ist.replace(hour=0, minute=0, second=0, microsecond=0) - reminders.IST


def _parse_day(v: str | None):
    if not v:
        return None
    try:
        d = datetime.strptime(v, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        raise bad_request("Use a date like 2026-12-31", "INVALID_DATE")
    return d - reminders.IST  # midnight IST of that day, in UTC


def _view_filter(view: str, now) -> dict:
    day0 = _ist_day_start(now)
    return {
        "today": {"status": "pending", "due_at": {"$gte": day0, "$lt": day0 + timedelta(days=1)}},
        "upcoming": {"status": "pending", "due_at": {"$gte": now}},
        "next24": {"status": "pending", "due_at": {"$gte": now, "$lt": now + timedelta(hours=24)}},
        "overdue": {"status": "pending", "due_at": {"$lt": now}},
        "completed": {"status": "completed"},
        "all": {},
    }.get(view, {"status": "pending", "due_at": {"$gte": now}})


@router.get("/follow-ups")
async def list_follow_ups(ctx: Ctx = Depends(approved_agent), view: str = Query("upcoming", max_length=20),
                          q: str | None = Query(None, max_length=100), priority: str | None = Query(None, max_length=10),
                          followup_type: str | None = Query(None, max_length=20), related_type: str | None = Query(None, max_length=10),
                          related_id: str | None = Query(None, max_length=24), date_from: str | None = Query(None, max_length=10),
                          date_to: str | None = Query(None, max_length=10),
                          page: int = Query(1, ge=1, le=1000), page_size: int = Query(20, ge=1, le=300)):
    repo = AgentRepo(ctx.agent_id)
    now = utcnow()
    f: dict = dict(_view_filter(view, now))
    if priority in C.FOLLOWUP_PRIORITIES:
        f["priority"] = priority
    if followup_type in C.FOLLOWUP_TYPES:
        f["followup_type"] = followup_type
    if related_type in ("buyer", "seller", "other", "property", "none"):
        f["related_type"] = related_type
    if related_id:
        f["related_id"] = oid_or_none(related_id)
    start, end = _parse_day(date_from), _parse_day(date_to)
    if start or end:
        rng = dict(f.get("due_at") or {})
        if start:
            rng["$gte"] = max(start, rng["$gte"]) if "$gte" in rng else start
        if end:
            rng["$lt"] = min(end + timedelta(days=1), rng["$lt"]) if "$lt" in rng else end + timedelta(days=1)
        f["due_at"] = rng
    if q and q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        f["$or"] = [{"title": rx}, {"related_name": rx}, {"related_mobile": rx}, {"related_ref": rx}, {"description": rx}]
    sort = [("updated_at", -1)] if view == "completed" else [("due_at", -1)] if view == "all" else [("due_at", 1)]
    total = await repo.follow_ups.count(f)
    items = await repo.follow_ups.find(f, sort=sort, skip=(page - 1) * page_size, limit=page_size)
    counts = {v: await repo.follow_ups.count(_view_filter(v, now)) for v in ("today", "upcoming", "next24", "overdue", "completed", "all")}
    counts["pending"] = await repo.follow_ups.count({"status": "pending"})
    await refresh_contacts(repo, items)
    return {"items": [followup_out(x, now) for x in items], "counts": counts, **paginate_meta(total, page, page_size)}


@router.get("/follow-ups/related-search")
async def related_search(ctx: Ctx = Depends(approved_agent), type: str = Query(..., pattern="^(buyer|seller|property)$"),
                         q: str | None = Query(None, max_length=100), page: int = Query(1, ge=1, le=1000),
                         page_size: int = Query(20, ge=1, le=50)):
    """Search the agent's own sellers, buyers or properties by name (any script, case-insensitive), full or partial mobile
    number, or reference ID. Paged, so every record can be reached."""
    repo = AgentRepo(ctx.agent_id)
    text = (q or "").strip()
    rx = {"$regex": re.escape(text), "$options": "i"} if text else None
    skip, limit = (page - 1) * page_size, page_size + 1  # one extra row tells whether there is a next page
    if type == "property":
        f = {"$or": [{"title": rx}, {"property_ref": rx}, {"village": rx}]} if rx else {}
        items = await repo.properties.find(f, sort=[("updated_at", -1), ("_id", -1)], skip=skip, limit=limit, projection={"title": 1, "property_ref": 1, "village": 1})
        return {"items": [{"id": sid(p["_id"]), "name": p.get("title") or p.get("property_ref"), "ref": p.get("property_ref"),
                           "mobile": None, "extra": p.get("village")} for p in items[:page_size]], "page": page, "has_more": len(items) > page_size}
    col, ref = (repo.buyers, "buyer_ref") if type == "buyer" else (repo.sellers, "seller_ref")
    f = {}
    if rx:
        ors = [{"full_name": rx}, {"mobile": rx}, {ref: rx}]
        digits = re.sub(r"\D", "", text)
        if len(digits) >= 3:  # "98480 99345", "+91-98480…": match the digits the way they are stored
            local = digits[2:] if len(digits) > 10 and digits.startswith("91") else digits
            ors.append({"mobile": {"$regex": re.escape(local)}})
        f = {"$or": ors}
    items = await col.find(f, sort=[("full_name", 1), ("_id", 1)], skip=skip, limit=limit, projection={"full_name": 1, "mobile": 1, ref: 1})
    return {"items": [{"id": sid(x["_id"]), "name": x["full_name"], "mobile": x.get("mobile"), "ref": x.get(ref),
                       "callable": bool(callable_number(x.get("mobile")))} for x in items[:page_size]],
            "page": page, "has_more": len(items) > page_size}


@router.get("/follow-ups/{fu_id}")
async def get_follow_up(fu_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    f = await repo.follow_ups.get(fu_id, "Follow-up")
    await refresh_contacts(repo, [f])
    return {"follow_up": followup_out(f)}


def _schedule(doc: dict, current: dict | None) -> dict:
    """Reminder fields for a new or changed follow-up; a new schedule gets a new reminder_seq (fresh dedupe key)."""
    merged = {**(current or {}), **doc}
    rem = reminders.reminder_fields(merged)
    changed = current is None or any(merged.get(k) != current.get(k) for k in
                                     ("due_at", "remind_before", "reminder_minutes", "reminder_enabled", "status")) or current.get("reminder_state") in (None, "off", "cancelled")
    if not changed:
        return {}
    return {**rem, "reminder_seq": (current or {}).get("reminder_seq", 0) + (1 if current else 0), "snoozed_until": None,
            "overdue_state": "pending" if merged.get("status", "pending") == "pending" else "done"}


def _validate_custom(data: FollowUpIn):
    if data.reminder_enabled and data.remind_before == "custom" and data.reminder_minutes is None:
        raise bad_request("Enter how many minutes before the follow-up to remind you", "REMINDER_MINUTES_REQUIRED")
    if data.related_type == "other" and not (data.contact_name and data.contact_mobile):
        raise bad_request("Enter the contact's name and mobile number", "CONTACT_DETAILS_REQUIRED")


@router.post("/follow-ups", status_code=201)
async def create_follow_up(data: FollowUpIn, ctx: Ctx = Depends(approved_agent)):
    _validate_custom(data)
    repo = AgentRepo(ctx.agent_id)
    doc = data.model_dump(exclude={"related_type", "related_id", "status", "contact_name", "contact_mobile"})
    doc.update(await _related(repo, data), status="pending")  # new follow-ups always start as Pending
    doc.update(_schedule(doc, None))
    f = await repo.follow_ups.insert(doc)
    await log_activity(repo, "created", "follow_up", f["_id"], f"Scheduled follow-up: {f['title']}", {"name": f["title"]})
    return {"follow_up": followup_out(f)}


@router.patch("/follow-ups/{fu_id}")
async def update_follow_up(fu_id: str, data: FollowUpIn, ctx: Ctx = Depends(approved_agent)):
    _validate_custom(data)
    repo = AgentRepo(ctx.agent_id)
    f = await repo.follow_ups.get(fu_id, "Follow-up")
    doc = data.model_dump(exclude={"related_type", "related_id", "status", "contact_name", "contact_mobile"})
    doc.update(await _related(repo, data))
    doc["status"] = data.status or f.get("status", "pending")
    if doc["status"] == "completed" and f.get("status") != "completed":
        doc["completed_at"] = utcnow()
    doc.update(_schedule(doc, f))
    f = await repo.follow_ups.update(f["_id"], doc)
    return {"follow_up": followup_out(f)}


class RescheduleIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    due_at: datetime


@router.post("/follow-ups/{fu_id}/reschedule")
async def reschedule_follow_up(fu_id: str, data: RescheduleIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    f = await repo.follow_ups.get(fu_id, "Follow-up")
    due = (data.due_at if data.due_at.tzinfo else data.due_at.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).replace(microsecond=0)
    if due <= utcnow():
        raise bad_request("Choose a time in the future", "FOLLOWUP_TIME_PAST")
    doc = {"due_at": due, "status": "pending", "completed_at": None}
    doc.update(_schedule(doc, {**f, "reminder_state": "force"}))
    f = await repo.follow_ups.update(f["_id"], doc)
    return {"follow_up": followup_out(f)}


class SnoozeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    minutes: Literal[5, 10, 15, 30]


@router.post("/follow-ups/{fu_id}/snooze")
async def snooze_follow_up(fu_id: str, data: SnoozeIn, ctx: Ctx = Depends(approved_agent)):
    """Reminds again after the chosen minutes (the follow-up time itself does not change)."""
    repo = AgentRepo(ctx.agent_id)
    f = await repo.follow_ups.get(fu_id, "Follow-up")
    if f.get("status") != "pending":
        raise bad_request("Only pending follow-ups can be snoozed", "FOLLOWUP_NOT_PENDING")
    at = utcnow() + timedelta(minutes=data.minutes)
    f = await repo.follow_ups.update(f["_id"], {"remind_at": at, "snoozed_until": at, "reminder_state": "scheduled", "reminder_enabled": True},
                                     extra={"$inc": {"reminder_seq": 1}})
    await repo.notifications.update_many({"follow_up_id": f["_id"], "read": False}, {"$set": {"read": True}})
    return {"follow_up": followup_out(f)}


@router.post("/follow-ups/{fu_id}/complete")
async def complete_follow_up(fu_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    f = await repo.follow_ups.get(fu_id, "Follow-up")
    f = await repo.follow_ups.update(f["_id"], {"status": "completed", "completed_at": utcnow(), "reminder_state": "cancelled", "overdue_state": "done"})
    await repo.notifications.update_many({"follow_up_id": f["_id"], "read": False}, {"$set": {"read": True}})
    await log_activity(repo, "completed", "follow_up", f["_id"], f"Completed follow-up: {f['title']}", {"name": f["title"]})
    return {"follow_up": followup_out(f)}


@router.delete("/follow-ups/{fu_id}")
async def delete_follow_up(fu_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    f = await repo.follow_ups.get(fu_id, "Follow-up")
    await repo.follow_ups.delete(f["_id"])  # the scheduler only reads existing follow-ups, so its reminder is gone too
    await repo.notifications.delete_many({"follow_up_id": f["_id"]})
    return {"ok": True}
