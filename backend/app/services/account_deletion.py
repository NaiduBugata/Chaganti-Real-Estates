"""Permanent deletion of an agent's own account and every record that belongs only to that agent.

The account is first marked `deleting` and all of its sessions are revoked, so no web or mobile
request can create new records while the purge runs. Every step is idempotent: if a step fails,
`purge_agent` can run again (on the next sign-in or registration attempt with the same details)
and finishes the job. The user document is removed last, which frees the email and mobile number
for a fresh registration. Agent references come from a counter that only increases, so a new
account always gets a new ID.

Kept on purpose (shared or audit data, no private business records):
- approved plans that are published in the shared catalogue, marked as from a deleted account;
- administrator audit events, plus one new event that records the deletion.
"""
from gridfs.errors import NoFile

from app.database.mongo import approval_db, auth_db, private_db, private_files, review_files
from app.utils.common import utcnow

# Every collection in the private database is keyed by agent_id (see database/indexes.py PRIVATE).
PRIVATE_COLLECTIONS = ["agent_profiles", "sellers", "properties", "buyers", "buyer_requirements", "property_media", "plans", "plan_versions",
                       "follow_ups", "notifications", "push_subscriptions", "agent_activity_logs", "counters", "property_counters", "upload_chunks",
                       "deals", "deal_reminders", "deal_status_history"]


async def begin_deletion(user: dict) -> None:
    """Lock the account and sign it out everywhere before anything is deleted."""
    await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"status": "deleting", "deletion_requested_at": utcnow()}})
    await auth_db().sessions.delete_many({"user_id": user["_id"]})


async def _delete_files(bucket, files_col, filt: dict) -> None:
    for f in await files_col.find(filt, {"_id": 1}).to_list(None):
        try:
            await bucket.delete(f["_id"])
        except NoFile:
            pass


async def purge_agent(user: dict) -> None:
    aid = user["_id"]
    pdb, adb = private_db(), approval_db()

    # 1. private business records and the agent's own uploaded files
    for name in PRIVATE_COLLECTIONS:
        await pdb[name].delete_many({"agent_id": aid})
    await _delete_files(private_files(), pdb["private_files.files"], {"metadata.agent_id": aid})

    # 2. approval database: keep only approved plans already shared in the catalogue
    shared = {"agent_id": aid, "status": "approved", "catalogue.published": True}
    kept = await adb.plan_submissions.find(shared, {"_id": 1, "file_id": 1}).to_list(None)
    keep_ids = [s["_id"] for s in kept]
    keep_files = [s["file_id"] for s in kept if s.get("file_id")]
    await adb.plan_submissions.update_many(shared, {"$set": {"owner_deleted": True, "updated_at": utcnow()}})
    own = {"agent_id": aid, "_id": {"$nin": keep_ids}}
    drop_ids = [s["_id"] for s in await adb.plan_submissions.find(own, {"_id": 1}).to_list(None)]
    if drop_ids:
        await adb.plan_reviews.delete_many({"submission_id": {"$in": drop_ids}})
        await adb.plan_access_grants.delete_many({"submission_id": {"$in": drop_ids}})
        await adb.plan_view_requests.delete_many({"submission_id": {"$in": drop_ids}})
        await adb.plan_submissions.delete_many({"_id": {"$in": drop_ids}})
    await _delete_files(review_files(), adb["review_files.files"], {"metadata.agent_id": aid, "_id": {"$nin": keep_files}})
    await adb.plan_access_grants.delete_many({"agent_id": aid})
    await adb.plan_view_requests.delete_many({"requester_id": aid})
    await adb.agent_events.delete_many({"agent_id": aid})
    await adb.password_recovery_requests.delete_many({"user_id": aid})
    app = await adb.agent_applications.find_one({"agent_id": aid}, {"_id": 1})
    if app:
        await adb.agent_approval_history.delete_many({"application_id": app["_id"]})
    await adb.agent_applications.delete_many({"agent_id": aid})

    # 3. sign-in data last: frees the email and mobile number
    await auth_db().sessions.delete_many({"user_id": aid})
    await auth_db().rate_limits.delete_many({"key": {"$in": [f"reauth:{aid}", f"password-change:{aid}"]}})
    res = await auth_db().users.delete_one({"_id": aid, "status": "deleting"})
    if res.deleted_count:
        await adb.admin_audit_events.insert_one({"admin_id": None, "admin_name": "", "action": "agent_account_deleted", "target_type": "agent",
                                                 "target_id": aid, "details": f"Agent {user.get('agent_ref')} deleted their own account", "created_at": utcnow()})


async def delete_account(user: dict) -> None:
    await begin_deletion(user)
    await purge_agent(user)


async def finish_pending_deletion(filt: dict) -> None:
    """Complete any deletion that stopped part-way (called before sign-in and registration)."""
    for u in await auth_db().users.find({**filt, "status": "deleting"}).to_list(None):
        await purge_agent(u)
