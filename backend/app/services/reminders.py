"""Follow-up reminders: a persistent backend scheduler, in-app notifications, live updates (SSE) and Web Push.

How it works
- Each follow-up stores `remind_at` (UTC), `reminder_state` (scheduled | sending | sent | off | cancelled) and
  `reminder_seq`, which goes up every time the reminder is rescheduled or snoozed.
- A background loop (started with the app) checks every REMINDER_POLL_SECONDS for due reminders and overdue
  follow-ups. Each one is claimed with an atomic find_one_and_update, so two loops or two server processes can never
  deliver the same reminder twice. The notification itself has a unique `dedupe_key`
  (follow-up id + reminder_seq + kind), so a retry after a crash cannot create a second copy either, and a push is
  only sent when that notification was newly created.
- Because due reminders are found from the database (not from timers in memory), reminders that fell due while the
  backend was stopped are delivered as soon as it starts again.
- Push messages never contain customer names or follow-up titles (they can show on a locked screen).
"""
import asyncio
import json
import logging
from collections import defaultdict
from datetime import timedelta

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.database.mongo import auth_db, private_db
from app.models.constants import REMINDER_OFFSETS
from app.utils.common import utcnow

log = logging.getLogger("cre.reminders")
STALE_CLAIM = timedelta(minutes=2)
IST = timedelta(hours=5, minutes=30)


# ---------------------------------------------------------------- reminder times

def reminder_fields(data: dict, now=None) -> dict:
    """remind_at / reminder_state for a follow-up being created or changed (data holds the stored follow-up fields)."""
    now = now or utcnow()
    if data.get("status", "pending") != "pending" or not data.get("reminder_enabled", True):
        return {"reminder_state": "off" if data.get("status", "pending") == "pending" else "cancelled", "remind_at": None}
    choice = data.get("remind_before") or "at_time"
    minutes = int(data.get("reminder_minutes") or 0) if choice == "custom" else REMINDER_OFFSETS.get(choice, 0)
    remind_at = data["due_at"] - timedelta(minutes=minutes)
    if remind_at < now <= data["due_at"]:
        remind_at = now  # the chosen time has already passed but the follow-up has not: remind right away
    if data["due_at"] < now:
        return {"reminder_state": "off", "remind_at": None}  # already overdue: the overdue notice covers it
    return {"reminder_state": "scheduled", "remind_at": remind_at}


# ---------------------------------------------------------------- live updates (SSE)

class Hub:
    """In-process publish/subscribe for Server-Sent Events, one queue per open browser tab."""

    def __init__(self):
        self.subs: dict = defaultdict(set)

    def subscribe(self, agent_id) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=50)
        self.subs[str(agent_id)].add(q)
        return q

    def unsubscribe(self, agent_id, q) -> None:
        self.subs[str(agent_id)].discard(q)

    def publish(self, agent_id, event: dict) -> None:
        for q in list(self.subs.get(str(agent_id), ())):
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                pass


hub = Hub()


# ---------------------------------------------------------------- Web Push

def _webpush_lib():
    try:
        import pywebpush  # noqa: F401
        return pywebpush
    except ImportError:
        return None


def push_problem() -> str | None:
    """Why browser notifications cannot be sent from this server, or None when they can."""
    s = get_settings()
    if not (s.VAPID_PUBLIC_KEY and s.VAPID_PRIVATE_KEY):
        return "vapid_missing"
    if _webpush_lib() is None:
        return "library_missing"
    return None


def push_enabled() -> bool:
    return push_problem() is None


def _send_push(sub: dict, payload: dict) -> int:
    """Returns the push service HTTP status (201 = accepted). Runs in a thread (pywebpush is blocking)."""
    lib = _webpush_lib()
    if lib is None:
        return 0
    s = get_settings()
    try:
        r = lib.webpush(subscription_info={"endpoint": sub["endpoint"], "keys": sub["keys"]}, data=json.dumps(payload, ensure_ascii=False),
                        vapid_private_key=s.VAPID_PRIVATE_KEY, vapid_claims={"sub": s.VAPID_SUBJECT}, ttl=3600, timeout=15,
                        headers={"Urgency": "high"})
        return r.status_code
    except lib.WebPushException as e:
        code = getattr(e.response, "status_code", 0) or 0
        log.warning("Push rejected by %s: HTTP %s", sub["endpoint"][:40], code)
        return code
    except Exception:  # noqa: BLE001
        log.exception("push failed")
        return 0


async def push_to_agent(agent_id, payload: dict) -> dict:
    """Sends to every browser the agent enabled. Expired subscriptions (404/410) and ones made with other VAPID keys
    (401/403) are removed. Returns {"accepted", "failed", "removed"}."""
    out = {"accepted": 0, "failed": 0, "removed": 0}
    if not push_enabled():
        return out
    db = private_db()
    subs = await db.push_subscriptions.find({"agent_id": agent_id}).to_list(20)
    for sub in subs:
        code = await asyncio.to_thread(_send_push, sub, payload)
        if code in (200, 201, 202):
            out["accepted"] += 1
            await db.push_subscriptions.update_one({"_id": sub["_id"]}, {"$set": {"last_success_at": utcnow()}})
        elif code in (401, 403, 404, 410):
            out["removed"] += 1
            await db.push_subscriptions.delete_one({"_id": sub["_id"], "agent_id": agent_id})
        else:
            out["failed"] += 1
    return out


async def _language(agent_id) -> str:
    u = await auth_db().users.find_one({"_id": agent_id}, {"preferences.language": 1})
    return ((u or {}).get("preferences") or {}).get("language") or "en"


def _ist(dt) -> str:
    return (dt + IST).strftime("%d %b, %I:%M %p")


PUSH_TEXT = {
    "en": {"follow_up_reminder": "Follow-up reminder", "follow_up_overdue": "Follow-up past due", "test": "Test notification",
           "test_body": "Desktop notifications are working for Chaganti Real Estate.", "at": "{time} IST", "priority": "{p} priority",
           "call": "Call Now", "view": "View follow-up", "buyer": "Buyer", "seller": "Seller"},
    "te": {"follow_up_reminder": "ఫాలో-అప్ రిమైండర్", "follow_up_overdue": "ఫాలో-అప్ గడువు దాటింది", "test": "పరీక్ష నోటిఫికేషన్",
           "test_body": "చాగంటి రియల్ ఎస్టేట్ డెస్క్‌టాప్ నోటిఫికేషన్లు పనిచేస్తున్నాయి.", "at": "{time} IST", "priority": "{p} ప్రాధాన్యత",
           "call": "ఇప్పుడే కాల్ చేయండి", "view": "ఫాలో-అప్ చూడండి", "buyer": "కొనుగోలుదారు", "seller": "అమ్మకందారు"},
}
TYPE_TE = {"call": "ఫోన్ కాల్", "site_visit": "ఆస్తి సందర్శన", "meeting": "సమావేశం", "negotiation": "బేరసారాలు", "payment": "చెల్లింపు",
           "documents": "పత్రాల సేకరణ", "other": "ఇతర"}
PRIORITY_TE = {"low": "తక్కువ", "medium": "మధ్యస్థం", "high": "ఎక్కువ", "urgent": "అత్యవసరం"}


def push_payload(f: dict, kind: str, lang: str, callable_contact: bool = False) -> dict:
    """Desktop notification: follow-up title, type, time (IST) and priority. Customer names and mobile numbers are never
    included, because the notification can show on a locked screen."""
    from app.models.constants import FOLLOWUP_PRIORITIES, FOLLOWUP_TYPES
    T = PUSH_TEXT.get(lang, PUSH_TEXT["en"])
    ftype = (TYPE_TE if lang == "te" else FOLLOWUP_TYPES).get(f.get("followup_type") or "call", "")
    prio = (PRIORITY_TE if lang == "te" else FOLLOWUP_PRIORITIES).get(f.get("priority") or "medium", "")
    who = T.get(f.get("related_type")) if f.get("related_type") in ("buyer", "seller") else None
    lines = [f["title"], " · ".join(x for x in (who, ftype, T["at"].format(time=_ist(f["due_at"])), T["priority"].format(p=prio)) if x)]
    out = {"title": T[kind], "body": "\n".join(lines), "url": f"/follow-ups?open={f['_id']}", "tag": f"fu-{f['_id']}-{kind}",
           "follow_up_id": str(f["_id"]), "urgent": f.get("priority") in ("high", "urgent") or kind == "follow_up_overdue"}
    if callable_contact:  # the number itself is fetched by the signed-in page, never sent through the push service
        out["actions"] = [{"action": "call", "title": T["call"]}, {"action": "view", "title": T["view"]}]
        out["call_url"] = f"/follow-ups?open={f['_id']}&call=1"
    return out


# ---------------------------------------------------------------- delivery

async def _deliver(f: dict, kind: str, seq: int) -> bool:
    """Creates the in-app notification (once) and, only when it was new, pushes it. Returns True if new."""
    db = private_db()
    agent_id = f["agent_id"]
    profile = await db.agent_profiles.find_one({"agent_id": agent_id}, {"preferences": 1})
    prefs = ((profile or {}).get("preferences") or {}).get("notifications") or {}
    wanted = prefs.get("follow_up_reminders", True)
    link = f"/follow-ups?open={f['_id']}"
    callable_contact = False
    if f.get("related_type") == "other":
        from app.services.contacts import callable_number
        callable_contact = bool(callable_number(f.get("related_mobile")))
    if f.get("related_type") in ("buyer", "seller") and f.get("related_id"):  # latest details of the selected contact
        from app.services.contacts import callable_number
        col = db.buyers if f["related_type"] == "buyer" else db.sellers
        cur = await col.find_one({"_id": f["related_id"], "agent_id": agent_id}, {"full_name": 1, "mobile": 1})
        f = {**f, "related_name": (cur or {}).get("full_name"), "related_mobile": (cur or {}).get("mobile")}
        callable_contact = bool(cur and callable_number(cur.get("mobile")))
    doc = {"agent_id": agent_id, "kind": kind, "title": "Follow-up overdue" if kind == "follow_up_overdue" else "Follow-up reminder",
           "message": f["title"], "link": link, "follow_up_id": f["_id"], "read": False, "created_at": utcnow(), "updated_at": utcnow(),
           "params": {"title": f["title"], "due_at": f["due_at"].isoformat(), "related_name": f.get("related_name") or "",
                      "related_type": f.get("related_type") or "none"},
           "dedupe_key": f"fu:{f['_id']}:{seq}:{kind}"}
    if wanted and f.get("notify_in_app", True):
        try:
            res = await db.notifications.insert_one(doc)
        except DuplicateKeyError:
            return False  # already delivered by an earlier attempt
        doc["_id"] = res.inserted_id
        hub.publish(agent_id, {"type": "notification", "kind": kind, "follow_up_id": str(f["_id"])})
    if wanted and f.get("notify_push", True):
        res = await push_to_agent(agent_id, push_payload(f, kind, await _language(agent_id), callable_contact))
        if not res["accepted"]:
            log.info("No browser accepted the %s push for follow-up %s (%s)", kind, f["_id"], res)
    return True


async def run_once(now=None) -> int:
    """One scheduler pass. Safe to run in several processes at once. Returns how many reminders were delivered."""
    db = private_db()
    now = now or utcnow()
    delivered = 0
    # a process that died mid-delivery leaves "sending": hand it back (the dedupe key stops a second copy)
    await db.follow_ups.update_many({"reminder_state": "sending", "claimed_at": {"$lt": now - STALE_CLAIM}}, {"$set": {"reminder_state": "scheduled"}})
    for _ in range(200):
        f = await db.follow_ups.find_one_and_update(
            {"reminder_state": "scheduled", "status": "pending", "remind_at": {"$lte": now}},
            {"$set": {"reminder_state": "sending", "claimed_at": now}}, sort=[("remind_at", 1)], return_document=ReturnDocument.AFTER)
        if not f:
            break
        seq = f.get("reminder_seq", 0)
        try:
            if await _deliver(f, "follow_up_reminder", seq):
                delivered += 1
        finally:
            await db.follow_ups.update_one({"_id": f["_id"], "reminder_state": "sending", "reminder_seq": seq},
                                           {"$set": {"reminder_state": "sent", "reminder_sent_at": utcnow()}})
    # overdue: once per schedule, when the follow-up time has passed and it is still pending
    for _ in range(200):
        f = await db.follow_ups.find_one_and_update(
            {"status": "pending", "overdue_state": "pending", "due_at": {"$lte": now}},
            {"$set": {"overdue_state": "done", "overdue_notified_at": now}}, sort=[("due_at", 1)], return_document=ReturnDocument.AFTER)
        if not f:
            break
        if await _deliver(f, "follow_up_overdue", f.get("reminder_seq", 0)):
            delivered += 1
    if get_settings().DEAL_REMINDERS_ENABLED:
        from app.services import deals  # sale reminders and overdue scheduled sales share this scheduler
        delivered += await deals.run_once(now)
    return delivered


CATCH_UP_SECONDS = 30


async def catch_up(now=None) -> int:
    """Runs a scheduler pass at most once every CATCH_UP_SECONDS across all instances (a lock document in MongoDB).
    Called when an app asks for notifications, so due reminders are created on time even where the hosting
    platform's cron runs rarely (Vercel Hobby: once a day). Never raises."""
    now = now or utcnow()
    try:
        from pymongo.errors import DuplicateKeyError
        try:  # matches only when the lock is due; otherwise the upsert hits the existing _id and fails
            await private_db().scheduler_locks.find_one_and_update(
                {"_id": "reminders", "next_at": {"$lte": now}}, {"$set": {"next_at": now + timedelta(seconds=CATCH_UP_SECONDS)}}, upsert=True)
        except DuplicateKeyError:
            return 0  # a pass ran less than CATCH_UP_SECONDS ago
        return await run_once(now)
    except Exception:  # noqa: BLE001 - a failed pass must never break the request that triggered it
        log.exception("Reminder catch-up pass failed")
        return 0


async def scheduler_loop(stop: asyncio.Event) -> None:
    interval = max(5, get_settings().REMINDER_POLL_SECONDS)
    log.info("Follow-up reminder scheduler started (every %ss)", interval)
    while not stop.is_set():
        try:
            n = await run_once()
            if n:
                log.info("Delivered %s follow-up reminder(s)", n)
        except Exception:  # noqa: BLE001 - keep the scheduler alive
            log.exception("Reminder scheduler pass failed")
        try:
            await asyncio.wait_for(stop.wait(), timeout=interval)
        except asyncio.TimeoutError:
            pass
