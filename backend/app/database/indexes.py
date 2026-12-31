"""Idempotent collection and index initialization. Never drops anything."""
from pymongo import ASCENDING as A, DESCENDING as D, IndexModel
from pymongo.errors import CollectionInvalid, OperationFailure

AUTH = {
    "rate_limits": [IndexModel([("expires_at", A)], expireAfterSeconds=0, name="ttl")],
    "users": [
        IndexModel([("role", A), ("created_at", D)], name="role_created"),
        IndexModel([("email", A)], unique=True, name="uniq_email"),
        IndexModel([("mobile", A)], unique=True, name="uniq_mobile"),
        IndexModel([("agent_ref", A)], unique=True, sparse=True, name="uniq_agent_ref"),
        IndexModel([("role", A), ("status", A)], name="role_status"),
    ],
    "sessions": [
        IndexModel([("token_hash", A)], unique=True, name="uniq_token"),
        IndexModel([("user_id", A)], name="by_user"),
        IndexModel([("expires_at", A)], expireAfterSeconds=0, name="ttl_expiry"),
    ],
    "counters": [],
}

PRIVATE = {
    "agent_profiles": [IndexModel([("agent_id", A)], unique=True, name="uniq_agent")],
    "sellers": [
        IndexModel([("agent_id", A), ("created_at", D)], name="agent_created"),
        IndexModel([("agent_id", A), ("name_lower", A)], name="agent_name"),
        IndexModel([("agent_id", A), ("mobile", A)], name="agent_mobile"),
        IndexModel([("agent_id", A), ("updated_at", D)], name="agent_updated"),
    ],
    "properties": [
        IndexModel([("agent_id", A), ("seller_id", A)], name="agent_seller"),
        IndexModel([("agent_id", A), ("category", A), ("status", A)], name="agent_cat_status"),
        IndexModel([("agent_id", A), ("district", A), ("mandal", A)], name="agent_location"),
        IndexModel([("agent_id", A), ("total_price_paise", A)], name="agent_price"),
        IndexModel([("agent_id", A), ("area_sqft", A)], name="agent_area"),
        IndexModel([("agent_id", A), ("property_ref", A)], unique=True, name="agent_ref"),
        IndexModel([("agent_id", A), ("is_draft", A), ("updated_at", D)], name="agent_draft"),
    ],
    "buyers": [
        IndexModel([("agent_id", A), ("created_at", D)], name="agent_created"),
        IndexModel([("agent_id", A), ("name_lower", A)], name="agent_name"),
        IndexModel([("agent_id", A), ("mobile", A)], name="agent_mobile"),
        IndexModel([("agent_id", A), ("status", A)], name="agent_status"),
    ],
    "buyer_requirements": [
        IndexModel([("agent_id", A), ("buyer_id", A)], name="agent_buyer"),
        IndexModel([("agent_id", A), ("category", A)], name="agent_cat"),
    ],
    "property_media": [
        IndexModel([("agent_id", A), ("property_id", A), ("sort", A)], name="agent_property"),
        IndexModel([("file_id", A)], unique=True, name="uniq_file"),
    ],
    "plans": [
        IndexModel([("agent_id", A), ("updated_at", D)], name="agent_updated"),
        IndexModel([("agent_id", A), ("status", A)], name="agent_status"),
    ],
    "plan_versions": [
        IndexModel([("agent_id", A), ("plan_id", A), ("version", A)], unique=True, name="agent_plan_version"),
    ],
    "follow_ups": [
        IndexModel([("agent_id", A), ("status", A), ("due_at", A)], name="agent_status_due"),
        IndexModel([("agent_id", A), ("related_id", A)], name="agent_related"),
        IndexModel([("reminder_state", A), ("remind_at", A)], name="reminder_due"),  # scheduler scan (all agents)
        IndexModel([("status", A), ("overdue_state", A), ("due_at", A)], name="overdue_due"),
    ],
    "notifications": [
        IndexModel([("agent_id", A), ("read", A), ("created_at", D)], name="agent_read_created"),
        IndexModel([("source_event_id", A)], unique=True, sparse=True, name="uniq_source_event"),
        IndexModel([("dedupe_key", A)], unique=True, sparse=True, name="uniq_dedupe"),  # one reminder per follow-up per schedule
    ],
    "push_subscriptions": [
        IndexModel([("agent_id", A), ("endpoint", A)], unique=True, name="agent_endpoint"),
    ],
    "agent_activity_logs": [IndexModel([("agent_id", A), ("created_at", D)], name="agent_created")],
    "counters": [],
    "property_counters": [IndexModel([("agent_id", A)], name="agent")],
    "upload_chunks": [IndexModel([("expires_at", A)], expireAfterSeconds=0, name="ttl"), IndexModel([("agent_id", A), ("upload_id", A), ("index", A)], name="agent_upload")],
    "deals": [
        IndexModel([("agent_id", A), ("deal_ref", A)], unique=True, name="agent_ref"),
        # one live (not cancelled) deal per property: a second sale request fails atomically
        IndexModel([("agent_id", A), ("property_id", A)], unique=True, partialFilterExpression={"live": True}, name="one_live_deal_per_property"),
        IndexModel([("agent_id", A), ("request_id", A)], unique=True, partialFilterExpression={"request_id": {"$type": "string"}}, name="uniq_request"),
        IndexModel([("agent_id", A), ("status", A), ("updated_at", D)], name="agent_status_updated"),
        IndexModel([("agent_id", A), ("buyer_id", A)], name="agent_buyer"),
        IndexModel([("status", A), ("scheduled_at", A)], name="scheduled_due"),  # scheduler scan (all agents)
    ],
    "deal_reminders": [
        IndexModel([("deal_id", A), ("seq", A), ("stage", A)], unique=True, name="uniq_stage"),
        IndexModel([("state", A), ("remind_at", A)], name="reminder_due"),  # scheduler scan (all agents)
        IndexModel([("agent_id", A), ("state", A), ("remind_at", A)], name="agent_state_due"),
        IndexModel([("agent_id", A), ("deal_id", A)], name="agent_deal"),
    ],
    "deal_status_history": [IndexModel([("agent_id", A), ("deal_id", A), ("created_at", A)], name="agent_deal_created")],
}

APPROVAL = {
    "agent_applications": [
        IndexModel([("agent_id", A)], unique=True, name="uniq_agent"),
        IndexModel([("status", A), ("submitted_at", D)], name="status_submitted"),
    ],
    "agent_approval_history": [IndexModel([("application_id", A), ("created_at", D)], name="app_created"), IndexModel([("created_at", D)], name="created")],
    "plan_submissions": [
        IndexModel([("agent_id", A), ("plan_id", A), ("version", A)], unique=True, name="agent_plan_version"),
        IndexModel([("status", A), ("catalogue.published", A), ("reviewed_at", D)], name="catalogue"),
        IndexModel([("status", A), ("submitted_at", D)], name="status_submitted"),
    ],
    "plan_reviews": [IndexModel([("submission_id", A), ("created_at", D)], name="sub_created"), IndexModel([("created_at", D)], name="created")],
    "admin_audit_events": [IndexModel([("created_at", D)], name="created")],
    "agent_events": [IndexModel([("agent_id", A), ("delivered", A), ("created_at", A)], name="agent_delivered")],
    "admin_notifications": [IndexModel([("read", A), ("created_at", D)], name="read_created")],
    "plan_view_requests": [
        IndexModel([("submission_id", A), ("requester_id", A)], unique=True, partialFilterExpression={"status": "pending"}, name="one_pending"),
        IndexModel([("requester_id", A), ("created_at", D)], name="requester_created"),
        IndexModel([("status", A), ("created_at", D)], name="status_created"),
    ],
    "plan_access_grants": [IndexModel([("submission_id", A), ("agent_id", A)], unique=True, name="uniq_grant")],
    "plan_view_history": [IndexModel([("request_id", A), ("created_at", D)], name="request_created"), IndexModel([("created_at", D)], name="created")],
    "app_releases": [IndexModel([("platform", A), ("version_code", D)], unique=True, name="platform_version"),
                     IndexModel([("platform", A), ("active", A)], name="platform_active")],
    "password_recovery_requests": [
        IndexModel([("status", A), ("created_at", D)], name="status_created"),
        IndexModel([("user_id", A), ("status", A)], name="user_status"),
    ],
}

VALIDATORS = {
    "sellers": {"$jsonSchema": {"bsonType": "object", "required": ["agent_id", "full_name", "mobile", "created_at"],
                                "properties": {"agent_id": {"bsonType": "objectId"}, "full_name": {"bsonType": "string"}}}},
    "buyers": {"$jsonSchema": {"bsonType": "object", "required": ["agent_id", "full_name", "mobile", "created_at"],
                               "properties": {"agent_id": {"bsonType": "objectId"}}}},
    # seller_id may be null only on drafts; the property service requires a seller before a property leaves draft
    "properties": {"$jsonSchema": {"bsonType": "object", "required": ["agent_id", "category", "title", "property_ref"],
                                   "properties": {"agent_id": {"bsonType": "objectId"}, "seller_id": {"bsonType": ["objectId", "null"]},
                                                  "total_price_paise": {"bsonType": ["long", "int", "null"]}}}},
    "follow_ups": {"$jsonSchema": {"bsonType": "object", "required": ["agent_id", "title", "due_at"], "properties": {"agent_id": {"bsonType": "objectId"}}}},
    "plans": {"$jsonSchema": {"bsonType": "object", "required": ["agent_id", "title", "status"], "properties": {"agent_id": {"bsonType": "objectId"}}}},
}


async def _ensure(db, spec: dict) -> list[str]:
    created = []
    existing = set(await db.list_collection_names())
    for name, indexes in spec.items():
        if name not in existing:
            try:
                kwargs = {"validator": VALIDATORS[name], "validationLevel": "moderate"} if name in VALIDATORS else {}
                await db.create_collection(name, **kwargs)
                created.append(f"{db.name}.{name}")
            except CollectionInvalid:
                pass
        if indexes:
            try:
                await db[name].create_indexes(indexes)
            except OperationFailure as exc:
                # Index with different options already exists; leave it untouched.
                print(f"  index warning on {db.name}.{name}: {exc.details.get('errmsg') if exc.details else exc}")
    return created


async def initialize(auth_db, private_db, approval_db) -> list[str]:
    created = []
    created += await _ensure(auth_db, AUTH)
    created += await _ensure(private_db, PRIVATE)
    created += await _ensure(approval_db, APPROVAL)
    # GridFS buckets: create their standard indexes
    for db, bucket in ((private_db, "private_files"), (approval_db, "review_files")):
        await db[f"{bucket}.files"].create_index([("filename", A), ("uploadDate", A)])
        await db[f"{bucket}.files"].create_index([("metadata.agent_id", A)], name="by_agent")
        await db[f"{bucket}.chunks"].create_index([("files_id", A), ("n", A)], unique=True)
    # Accounts created before language support must pick a language once (idempotent, never overwrites a choice).
    await auth_db.users.update_many({"preferences.language_selected": {"$exists": False}},
                                    {"$set": {"preferences.language_selected": False}})
    await auth_db.users.update_many({"preferences.language": {"$exists": False}}, {"$set": {"preferences.language": None}})
    await auth_db.users.update_many({"preferences.theme": {"$exists": False}}, {"$set": {"preferences.theme": "light"}})
    # Keep validators of existing collections in step with the code (non-destructive collMod)
    for db, spec in ((auth_db, AUTH), (private_db, PRIVATE), (approval_db, APPROVAL)):
        names = set(await db.list_collection_names())
        for name in spec:
            if name in VALIDATORS and name in names:
                await db.command("collMod", name, validator=VALIDATORS[name], validationLevel="moderate")
    # Property categories were consolidated into five; remap earlier ids (idempotent; property IDs and data are kept).
    from app.models.constants import LEGACY_CATEGORY_MAP
    for old, new in LEGACY_CATEGORY_MAP.items():
        await private_db.properties.update_many({"category": old}, {"$set": {"category": new}})
        await private_db.buyer_requirements.update_many({"category": old}, {"$set": {"category": new}})
    await private_db.properties.update_many({"category": "apartment", "details.project_name": {"$exists": True}, "details.apartment_name": {"$exists": False}},
                                            {"$rename": {"details.project_name": "details.apartment_name"}})
    await _migrate_round3(auth_db, private_db, approval_db)
    # Follow-up reminders: give existing pending follow-ups a reminder at their scheduled time (future ones only, so a
    # restart never floods old reminders); everything else is left as it was. Idempotent.
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    await private_db.follow_ups.update_many({"reminder_state": {"$exists": False}, "status": "pending", "due_at": {"$gt": now}},
                                            [{"$set": {"reminder_state": "scheduled", "remind_at": "$due_at", "reminder_enabled": True,
                                                       "remind_before": "at_time", "reminder_seq": 0, "notify_in_app": True, "notify_push": True,
                                                       "overdue_state": "pending", "followup_type": {"$ifNull": ["$followup_type", "call"]}}}])
    await private_db.follow_ups.update_many({"reminder_state": {"$exists": False}},
                                            [{"$set": {"reminder_state": "off", "reminder_seq": 0, "overdue_state": "done",
                                                       "followup_type": {"$ifNull": ["$followup_type", "call"]}}}])
    return created


async def _migrate_round3(auth_db, private_db, approval_db) -> None:
    """Idempotent. Direct registration, Telugu display names, subscription metadata, admin password
    setup and the approved-plan catalogue. Historical approval records are kept."""
    from app.core.config import get_settings
    from app.core.security import verify_password
    from app.services.auth_service import subscription_fields
    from app.utils.transliterate import to_telugu
    users = auth_db.users
    # 1. registration no longer needs approval; suspended accounts stay suspended
    pending = ("pending", "under_review", "correction_required")
    await users.update_many({"role": "agent", "status": {"$in": list(pending)}}, {"$set": {"status": "approved", "migrated_from_pending": True}})
    await users.update_many({"role": "agent", "status": "rejected"}, {"$set": {"status": "suspended", "migrated_from_rejected": True}})
    await approval_db.agent_applications.update_many({"status": {"$in": list(pending)}}, {"$set": {"status": "approved"}})
    await approval_db.agent_applications.update_many({"status": "rejected"}, {"$set": {"status": "suspended"}})
    # 2. Telugu display names and 3. internal subscription period (from the registration date)
    async for u in users.find({"role": "agent", "$or": [{"display_name_te": {"$exists": False}}, {"subscription_status": {"$exists": False}}]}):
        upd = {}
        if "display_name_te" not in u:
            upd["display_name_te"] = to_telugu(u.get("full_name"))
        if "subscription_status" not in u:
            upd.update(subscription_fields(u.get("created_at")))
        await users.update_one({"_id": u["_id"]}, {"$set": upd})
    # 4. an administrator still using the bootstrap password must set a new one (password itself is never reset)
    bootstrap = get_settings().ADMIN_BOOTSTRAP_PASSWORD
    async for a in users.find({"role": "admin", "must_change_password": {"$exists": False}}):
        await users.update_one({"_id": a["_id"]}, {"$set": {"must_change_password": bool(bootstrap) and verify_password(a.get("password_hash"), bootstrap)}})
    await users.update_many({"role": "admin"}, {"$unset": {"mfa_enabled": "", "mfa_secret": "", "mfa_pending_secret": ""}})
    # 5. plans approved before the catalogue existed are listed with their submitted title, category and location
    async for s in approval_db.plan_submissions.find({"status": "approved", "catalogue": {"$exists": False}}):
        await approval_db.plan_submissions.update_one({"_id": s["_id"]}, {"$set": {"catalogue": {
            "title": s["title"], "category": s.get("category"), "location": s.get("location"), "published": True,
            "published_at": s.get("reviewed_at"), "reviewed_at": s.get("reviewed_at")}}})
