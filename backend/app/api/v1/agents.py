from typing import Literal

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, EmailStr

from app.services.preferences import set_language, set_theme
from app.api.v1.auth import agent_me
from app.core.errors import bad_request, conflict
from app.core.security import verify_password
from app.database.mongo import approval_db, auth_db
from app.dependencies.auth import Ctx, approved_agent, current_agent
from app.repositories.owned import AgentRepo
from app.schemas.common import Medium, Name, OptMobile, Short, Strict, Mobile
from app.services.agent_events import log_activity, sync_agent
from app.services.file_service import delete_private, store_private
from app.utils.common import iso, sid, utcnow
from app.utils.files import IMAGE_TYPES, read_validated
from app.utils.transliterate import to_telugu
from app.services.file_service import publish_profile_photo

router = APIRouter(prefix="/agent", tags=["agent"])


class ProfileUpdateIn(Strict):
    display_name_te: Short | None = None
    agency_name: Short | None = None
    office_address: Medium | None = None
    state: Short | None = None
    district: Short | None = None
    city: Short | None = None
    alt_mobile: OptMobile = None
    years_experience: int | None = None
    rera_number: Short | None = None


class IdentityChangeIn(Strict):
    full_name: Name | None = None
    mobile: Mobile | None = None
    email: EmailStr | None = None
    current_password: str


class NotificationPrefs(Strict):
    account_updates: bool = True
    plan_updates: bool = True
    follow_up_reminders: bool = True


class PreferencesIn(Strict):
    theme: Literal["light", "dark"] | None = None
    language: Literal["en", "te"] | None = None
    notifications: NotificationPrefs | None = None


PROFILE_FIELDS = ["full_name", "email", "mobile", "agent_ref", "agency_name", "office_address", "state", "district", "city",
                  "alt_mobile", "years_experience", "rera_number", "preferences"]


async def _profile_out(ctx: Ctx) -> dict:
    repo = AgentRepo(ctx.agent_id)
    p = await repo.agent_profiles.find_one({}) or {}
    app = await approval_db().agent_applications.find_one({"agent_id": ctx.agent_id}, {"identity_change": 1})
    user = await agent_me(ctx.user)
    profile = {k: p.get(k) for k in PROFILE_FIELDS}
    profile["preferences"] = user["preferences"]
    return {
        "user": user,
        "profile": profile,
        "identity_change": _identity_out((app or {}).get("identity_change")),
    }


def _identity_out(ic):
    if not ic:
        return None
    return {"requested": ic.get("requested"), "status": ic.get("status"), "requested_at": iso(ic.get("requested_at")),
            "reviewed_at": iso(ic.get("reviewed_at")), "remarks": ic.get("remarks")}


@router.get("/me")
async def get_me(ctx: Ctx = Depends(current_agent)):
    if ctx.user["status"] == "approved":
        await sync_agent(AgentRepo(ctx.agent_id), ctx.user)
    return await _profile_out(ctx)


@router.patch("/me")
async def update_me(data: ProfileUpdateIn, ctx: Ctx = Depends(approved_agent)):
    if data.years_experience is not None and not (0 <= data.years_experience <= 70):
        raise bad_request("Years of experience must be between 0 and 70", "INVALID_EXPERIENCE")
    repo = AgentRepo(ctx.agent_id)
    fields = data.model_dump(exclude={"display_name_te"})
    await repo.agent_profiles.col.update_one(repo.agent_profiles.scope(), {"$set": {**fields, "updated_at": utcnow()}})
    # Telugu display name is a presentation label only; the registered name is never changed here.
    te = (data.display_name_te or "").strip() or to_telugu(ctx.user["full_name"])
    await auth_db().users.update_one({"_id": ctx.agent_id}, {"$set": {"display_name_te": te, "updated_at": utcnow()}})
    ctx.user["display_name_te"] = te
    # keep the administrator's registry record (location/agency) in step
    await approval_db().agent_applications.update_one({"agent_id": ctx.agent_id}, {"$set": {k: fields.get(k) for k in (
        "agency_name", "office_address", "state", "district", "city", "alt_mobile", "years_experience", "rera_number")}})
    await log_activity(repo, "updated", "profile", ctx.agent_id, "Profile updated", {})
    return await _profile_out(ctx)


@router.patch("/me/preferences")
async def update_prefs(data: PreferencesIn, ctx: Ctx = Depends(current_agent)):
    repo = AgentRepo(ctx.agent_id)
    upd = {}
    if data.theme:
        await set_theme(ctx.user, data.theme)
    if data.language:
        await set_language(ctx.user, data.language)
    if data.notifications:
        upd["preferences.notifications"] = data.notifications.model_dump()
    if upd:
        await repo.agent_profiles.col.update_one(repo.agent_profiles.scope(), {"$set": upd})
    return await _profile_out(ctx)


@router.post("/me/photo")
async def upload_photo(file: UploadFile = File(...), ctx: Ctx = Depends(current_agent)):
    data, ctype, name = await read_validated(file, IMAGE_TYPES)
    repo = AgentRepo(ctx.agent_id)
    profile = await repo.agent_profiles.find_one({}, {"photo_file_id": 1}) or {}
    fid = await store_private(ctx.agent_id, data, ctype, name, "profile_photo")
    await repo.agent_profiles.col.update_one(repo.agent_profiles.scope(), {"$set": {"photo_file_id": fid}})
    await delete_private(ctx.agent_id, profile.get("photo_file_id"))
    await publish_profile_photo(ctx.agent_id, data, ctype, name)
    return await _profile_out(ctx)


@router.delete("/me/photo")
async def delete_photo(ctx: Ctx = Depends(current_agent)):
    repo = AgentRepo(ctx.agent_id)
    profile = await repo.agent_profiles.find_one({}, {"photo_file_id": 1}) or {}
    await repo.agent_profiles.col.update_one(repo.agent_profiles.scope(), {"$set": {"photo_file_id": None}})
    await delete_private(ctx.agent_id, profile.get("photo_file_id"))
    await publish_profile_photo(ctx.agent_id, None)
    return await _profile_out(ctx)


@router.post("/me/identity-change")
async def request_identity_change(data: IdentityChangeIn, ctx: Ctx = Depends(approved_agent)):
    """Name, mobile and email changes require administrator re-approval before taking effect."""
    if not verify_password(ctx.user.get("password_hash"), data.current_password):
        raise bad_request("Current password is incorrect", "INVALID_PASSWORD")
    requested = {}
    if data.full_name and data.full_name != ctx.user["full_name"]:
        requested["full_name"] = data.full_name
    if data.mobile and data.mobile != ctx.user["mobile"]:
        requested["mobile"] = data.mobile
    if data.email and data.email.lower() != ctx.user["email"]:
        requested["email"] = data.email.lower()
    if not requested:
        raise bad_request("No identity changes were requested", "NO_CHANGES")
    ors = [{k: v} for k, v in requested.items() if k in ("email", "mobile")]
    if ors and await auth_db().users.find_one({"$or": ors, "_id": {"$ne": ctx.agent_id}}, {"_id": 1}):
        raise conflict("That email or mobile number is already in use", "ACCOUNT_EXISTS")
    now = utcnow()
    adb = approval_db()
    app = await adb.agent_applications.find_one_and_update(
        {"agent_id": ctx.agent_id},
        {"$set": {"identity_change": {"requested": requested, "status": "pending", "requested_at": now}, "updated_at": now}})
    await adb.agent_approval_history.insert_one({"application_id": app["_id"], "agent_id": ctx.agent_id, "agent_ref": ctx.user["agent_ref"],
                                                 "action": "identity_change_requested", "status": app["status"], "by": "agent",
                                                 "remarks": ", ".join(requested.keys()), "created_at": now})
    await adb.admin_notifications.insert_one({"kind": "identity_change", "title": "Identity change request",
                                              "message": f"{ctx.user['full_name']} ({ctx.user['agent_ref']}) requested an identity change",
                                              "params": {"name": ctx.user["full_name"], "ref": ctx.user["agent_ref"]},
                                              "link": f"/admin/agents/{ctx.agent_id}", "read": False, "created_at": now})
    return await _profile_out(ctx)


@router.delete("/me/identity-change")
async def cancel_identity_change(ctx: Ctx = Depends(approved_agent)):
    await approval_db().agent_applications.update_one({"agent_id": ctx.agent_id, "identity_change.status": "pending"},
                                                      {"$unset": {"identity_change": ""}})
    return await _profile_out(ctx)


@router.get("/dashboard")
async def dashboard(ctx: Ctx = Depends(approved_agent)):
    from app.services.serializers import buyer_brief, followup_out, seller_brief, plan_brief, property_brief
    repo = AgentRepo(ctx.agent_id)
    await sync_agent(repo, ctx.user)
    now = utcnow()
    sellers = await repo.sellers.count()
    buyers = await repo.buyers.count()
    plans = await repo.plans.count()
    approved_plans = await repo.plans.count({"approved_version": {"$ne": None}})
    pending_fu = await repo.follow_ups.count({"status": "pending"})
    overdue_fu = await repo.follow_ups.count({"status": "pending", "due_at": {"$lt": now}})
    properties = await repo.properties.count({"is_draft": {"$ne": True}})
    available = await repo.properties.count({"is_draft": {"$ne": True}, "status": "available"})
    drafts = await repo.properties.count({"is_draft": True})
    recent_properties = await repo.properties.find({}, sort=[("created_at", -1)], limit=5)
    recent_sellers = await repo.sellers.find({}, sort=[("created_at", -1)], limit=5)
    recent_buyers = await repo.buyers.find({}, sort=[("created_at", -1)], limit=5)
    plan_updates = await repo.plans.find({"status": {"$ne": "draft"}}, sort=[("updated_at", -1)], limit=5)
    upcoming = await repo.follow_ups.find({"status": "pending"}, sort=[("due_at", 1)], limit=6)
    return {
        "counts": {"sellers": sellers, "buyers": buyers, "plans": plans, "approved_plans": approved_plans, "properties": properties,
                   "follow_ups": pending_fu, "overdue_follow_ups": overdue_fu, "available_properties": available, "draft_properties": drafts},
        "recent_properties": [property_brief(p) for p in recent_properties],
        "recent_sellers": [seller_brief(s) for s in recent_sellers],
        "recent_buyers": [buyer_brief(b) for b in recent_buyers],
        "plan_updates": [plan_brief(p) for p in plan_updates],
        "upcoming_follow_ups": [followup_out(f, now) for f in upcoming],
    }
