"""Agent-side activity log, notifications and synchronisation with the approval database.

Administrators never write into the private database. Instead, admin actions append events to
`cre_approvals.agent_events` and update `plan_submissions`; the agent's own requests pull those
changes into the agent's private notifications and plan records.
"""
from pymongo.errors import DuplicateKeyError

from app.database.mongo import approval_db
from app.repositories.owned import AgentRepo
from app.utils.common import utcnow

DEFAULT_NOTIFICATION_PREFS = {"account_updates": True, "plan_updates": True, "follow_up_reminders": True}


async def log_activity(repo: AgentRepo, action: str, entity_type: str, entity_id=None, label: str = "", params: dict | None = None) -> None:
    """`label` is an English fallback; the frontend renders `activity.<entity_type>.<action>` with `params`."""
    await repo.agent_activity_logs.insert({"action": action, "entity_type": entity_type, "entity_id": entity_id, "label": label[:200], "params": params or {}})


async def notify(repo: AgentRepo, kind: str, title: str, message: str, link: str | None = None, source_event_id=None, category: str = "account_updates",
                 params: dict | None = None) -> None:
    profile = await repo.agent_profiles.find_one({}, {"preferences": 1})
    prefs = {**DEFAULT_NOTIFICATION_PREFS, **((profile or {}).get("preferences", {}).get("notifications") or {})}
    if not prefs.get(category, True):
        return
    doc = {"kind": kind, "title": title, "message": message, "link": link, "params": params or {}, "read": False}
    if source_event_id is not None:
        doc["source_event_id"] = source_event_id
    try:
        await repo.notifications.insert(doc)
    except DuplicateKeyError:
        pass


async def sync_agent(repo: AgentRepo, user: dict | None = None) -> None:
    adb = approval_db()
    aid = repo.agent_id

    # 1. deliver admin-originated events
    events = await adb.agent_events.find({"agent_id": aid, "delivered": False}).sort("created_at", 1).limit(100).to_list(None)
    for ev in events:
        await notify(repo, ev["kind"], ev["title"], ev["message"], ev.get("link"), source_event_id=ev["_id"], category=ev.get("category", "account_updates"),
                     params=ev.get("params"))
    if events:
        await adb.agent_events.update_many({"_id": {"$in": [e["_id"] for e in events]}, "agent_id": aid}, {"$set": {"delivered": True}})

    # 2. reflect admin review outcomes on the agent's own plan versions
    open_versions = await repo.plan_versions.find({"status": {"$in": ["in_process", "under_review"]}}, limit=500)
    if open_versions:
        subs = await adb.plan_submissions.find({"agent_id": aid, "_id": {"$in": [v["submission_id"] for v in open_versions if v.get("submission_id")]}}).to_list(None)
        by_id = {s["_id"]: s for s in subs}
        for v in open_versions:
            s = by_id.get(v.get("submission_id"))
            if not s or s["status"] == v["status"]:
                continue
            await repo.plan_versions.update(v["_id"], {"status": s["status"], "review_remarks": s.get("review_remarks"), "reviewed_at": s.get("reviewed_at")})
            plan = await repo.plans.find_one({"_id": v["plan_id"]})
            if plan and plan.get("current_version") == v["version"]:
                upd = {"status": s["status"]}
                if s["status"] == "approved":
                    upd["approved_version"] = v["version"]
                await repo.plans.update(plan["_id"], upd)

    # 3. follow-up reminders are delivered by the backend scheduler (app/services/reminders.py)

    # 4. keep private profile identity in step with the approved account identity
    if user:
        await repo.agent_profiles.col.update_one(
            {"agent_id": aid, "$or": [{"full_name": {"$ne": user["full_name"]}}, {"mobile": {"$ne": user["mobile"]}}, {"email": {"$ne": user["email"]}}]},
            {"$set": {"full_name": user["full_name"], "mobile": user["mobile"], "email": user["email"]}})
