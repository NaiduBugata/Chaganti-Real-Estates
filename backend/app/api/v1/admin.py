"""Administrator API.

PRIVACY BOUNDARY: this module only imports the auth and approval databases. It has no access to
the private agent database (sellers, buyers, properties, photos, private plans, follow-ups).
Admin decisions reach agents through the `agent_events` outbox and `plan_submissions` status.
"""
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import StringConstraints

from app.services.preferences import LanguageIn, ThemeIn, account_prefs, set_language, set_theme
from app.core.errors import AppError, bad_request, conflict, not_found
from app.core.security import hash_password, hash_token, verify_password
from app.database.mongo import approval_db, auth_db
from app.dependencies.auth import Ctx, current_admin, current_admin_any
from app.schemas.auth import AdminLoginIn, PasswordChangeIn
from app.utils import rate_limit
from app.utils.transliterate import to_telugu
from app.schemas.common import Strict
from app.services import auth_service
from app.services.file_service import stream_review
from app.utils.common import contains_regex, iso, oid, paginate_meta, sid, utcnow
from datetime import timedelta

router = APIRouter(prefix="/admin", tags=["admin"])

Reason = Annotated[str, StringConstraints(min_length=3, max_length=1000)]
Remarks = Annotated[str, StringConstraints(max_length=1000)]


class ReasonIn(Strict):
    reason: Reason


class RemarksIn(Strict):
    remarks: Remarks | None = None


class CatalogueIn(Strict):
    """Metadata other agents may see in the shared catalogue (reviewed by the administrator before publication)."""
    title: Annotated[str, StringConstraints(min_length=2, max_length=150)]
    category: Annotated[str, StringConstraints(max_length=40)]
    location: Annotated[str, StringConstraints(max_length=150)] | None = None
    published: bool = True


class ApproveIn(Strict):
    remarks: Remarks | None = None
    catalogue: CatalogueIn | None = None


def _catalogue_out(s: dict) -> dict:
    c = s.get("catalogue") or {}
    return {"title": c.get("title") or s["title"], "category": c.get("category") or s.get("category"),
            "location": c.get("location") if "location" in c else s.get("location"), "published": bool(c.get("published")),
            "published_at": iso(c.get("published_at"))}


def _clean_catalogue(data: CatalogueIn, s: dict, now) -> dict:
    from app.models.constants import PLAN_CATEGORIES
    if data.category not in PLAN_CATEGORIES:
        raise bad_request("Unknown plan category", "INVALID_CATEGORY")
    prev = s.get("catalogue") or {}
    return {"title": data.title, "category": data.category, "location": data.location or None, "published": data.published,
            "published_at": (prev.get("published_at") or now) if data.published else None, "reviewed_at": now}


def _admin_out(u: dict) -> dict:
    return {"id": sid(u["_id"]), "role": "admin", "full_name": u["full_name"], "email": u["email"], "must_change_password": bool(u.get("must_change_password")),
            "last_login_at": iso(u.get("last_login_at")), "preferences": account_prefs(u)}


async def _audit(ctx: Ctx, action: str, target_type: str, target_id, details: str = "") -> None:
    await approval_db().admin_audit_events.insert_one({"admin_id": ctx.user_id, "admin_name": ctx.user["full_name"], "action": action,
                                                       "target_type": target_type, "target_id": target_id, "details": details[:500], "created_at": utcnow()})


async def _agent_event(agent_id, kind: str, title: str, message: str, link: str, category: str = "account_updates", params: dict | None = None) -> None:
    """`kind` doubles as the frontend translation key; `params` carries user-entered values (never translated)."""
    await approval_db().agent_events.insert_one({"agent_id": agent_id, "kind": kind, "title": title, "message": message, "link": link,
                                                 "params": params or {}, "category": category, "delivered": False, "created_at": utcnow()})


# ------------------------------------------------------------------ auth

@router.post("/auth/login")
async def admin_login(data: AdminLoginIn, request: Request, response: Response):
    user = await auth_service.login(data.email, data.password, "admin", request, response)
    await approval_db().admin_audit_events.insert_one({"admin_id": user["_id"], "admin_name": user["full_name"], "action": "login",
                                                       "target_type": "admin", "target_id": user["_id"], "created_at": utcnow()})
    return {"user": _admin_out(user)}


@router.post("/auth/logout")
async def admin_logout(request: Request, response: Response):
    await auth_service.revoke_session(request, "admin")
    auth_service.clear_cookies(response, "admin")
    return {"ok": True}


@router.get("/auth/me")
async def admin_me(ctx: Ctx = Depends(current_admin_any)):
    return {"user": _admin_out(ctx.user)}


@router.get("/auth/preferences")
async def admin_get_preferences(ctx: Ctx = Depends(current_admin_any)):
    return {"success": True, **account_prefs(ctx.user)}


@router.patch("/auth/preferences/language")
async def admin_update_language(data: LanguageIn, ctx: Ctx = Depends(current_admin_any)):
    return await set_language(ctx.user, data.language)


@router.patch("/auth/preferences/theme")
async def admin_update_theme(data: ThemeIn, ctx: Ctx = Depends(current_admin_any)):
    await set_theme(ctx.user, data.theme)
    return {"success": True, **account_prefs(ctx.user)}


@router.post("/auth/password/setup")
async def admin_password_setup(data: PasswordChangeIn, request: Request, response: Response, ctx: Ctx = Depends(current_admin_any)):
    """First sign-in with the bootstrap credentials: replace the initial password. All earlier sessions
    (including the current one) are revoked and a fresh session is issued."""
    if not ctx.user.get("must_change_password"):
        raise conflict("The password has already been set", "PASSWORD_ALREADY_SET")
    await rate_limit.check(f"admin-setup:{ctx.user_id}", 10, 900)
    if not verify_password(ctx.user.get("password_hash"), data.current_password):
        raise bad_request("Current password is incorrect", "INVALID_PASSWORD")
    if data.current_password == data.new_password:
        raise bad_request("New password must be different from the current password", "SAME_PASSWORD")
    now = utcnow()
    await auth_db().users.update_one({"_id": ctx.user_id}, {"$set": {"password_hash": hash_password(data.new_password), "must_change_password": False,
                                                                     "password_changed_at": now, "updated_at": now}})
    await auth_service.revoke_all_sessions(ctx.user_id)
    ctx.user["must_change_password"] = False
    await auth_service.create_session(response, request, ctx.user)
    await _audit(ctx, "initial_password_set", "admin", ctx.user_id)
    return {"user": _admin_out(ctx.user)}


@router.post("/auth/password/change")
async def admin_change_password(data: PasswordChangeIn, ctx: Ctx = Depends(current_admin)):
    await auth_service.change_password(ctx, data.current_password, data.new_password)
    await _audit(ctx, "password_changed", "admin", ctx.user_id)
    return {"ok": True}


# ------------------------------------------------------------------ dashboard & notifications

@router.get("/dashboard")
async def dashboard(ctx: Ctx = Depends(current_admin)):
    adb = approval_db()
    now = utcnow()
    users = auth_db().users
    plans = {r["_id"]: r["n"] for r in await (await adb.plan_submissions.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])).to_list(None)}
    recent_plans = await adb.plan_submissions.find({"status": {"$in": ["in_process", "under_review"]}}).sort("submitted_at", -1).limit(5).to_list(None)
    recent_requests = await adb.plan_view_requests.find({"status": "pending"}).sort("created_at", -1).limit(5).to_list(None)
    return {
        "cards": {
            "registered_agents": await users.count_documents({"role": "agent"}),
            "subscribed_agents": await users.count_documents({"role": "agent", "subscription_status": "active", "subscription_expires_at": {"$gt": now}}),
            "plans_under_review": plans.get("in_process", 0) + plans.get("under_review", 0),
            "approved_plans": plans.get("approved", 0),
            "pending_view_requests": await adb.plan_view_requests.count_documents({"status": "pending"}),
            "rejected_plans": plans.get("rejected", 0),
            "approved_agents": await users.count_documents({"role": "agent", "status": "approved"}),
            "pending_registrations": await users.count_documents({"role": "agent", "status": {"$in": ["pending", "under_review", "correction_required"]}}),
        },
        "suspended_agents": await users.count_documents({"role": "agent", "status": "suspended"}),
        "pending_recovery_requests": await adb.password_recovery_requests.count_documents({"status": "open"}),
        "pending_identity_changes": await adb.agent_applications.count_documents({"identity_change.status": "pending"}),
        "recent_submissions": [_sub_brief(s) for s in recent_plans],
        "recent_view_requests": [_vr_out(r) for r in recent_requests],
    }


@router.get("/notifications")
async def admin_notifications(ctx: Ctx = Depends(current_admin), page: int = Query(1, ge=1, le=1000), page_size: int = Query(20, ge=1, le=100)):
    col = approval_db().admin_notifications
    total = await col.count_documents({})
    items = await col.find({}).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size).to_list(None)
    return {"items": [{"id": sid(n["_id"]), "kind": n["kind"], "title": n["title"], "message": n["message"], "link": n.get("link"), "params": n.get("params") or {},
                       "read": n.get("read", False), "created_at": iso(n["created_at"])} for n in items],
            "unread": await col.count_documents({"read": False}), **paginate_meta(total, page, page_size)}


@router.post("/notifications/{nid}/read")
async def admin_notification_read(nid: str, ctx: Ctx = Depends(current_admin)):
    await approval_db().admin_notifications.update_one({"_id": oid(nid)}, {"$set": {"read": True}})
    return {"ok": True}


@router.post("/notifications/read-all")
async def admin_notifications_read_all(ctx: Ctx = Depends(current_admin)):
    await approval_db().admin_notifications.update_many({"read": False}, {"$set": {"read": True}})
    return {"ok": True}


# ------------------------------------------------------------------ registered agents (registry only; never business records)

def _subscription(u: dict) -> dict:
    exp = u.get("subscription_expires_at")
    status = u.get("subscription_status") or "none"
    if status == "active" and exp and exp <= utcnow():
        status = "expired"
    return {"subscription_status": status, "subscription_type": u.get("subscription_type"),
            "subscription_started_at": iso(u.get("subscription_started_at")), "subscription_expires_at": iso(exp)}


def _agent_row(u: dict, a: dict) -> dict:
    return {"id": sid(u["_id"]), "agent_ref": u.get("agent_ref"), "full_name": u["full_name"], "display_name_te": u.get("display_name_te"),
            "mobile": u.get("mobile"), "email": u.get("email"), "agency_name": a.get("agency_name"), "district": a.get("district"),
            "city": a.get("city"), "state": a.get("state"), "status": u.get("status"), "registered_at": iso(u.get("created_at")),
            "photo_url": f"/api/v1/admin/agents/{sid(u['_id'])}/photo" if a.get("photo_file_id") else None,
            "identity_change_pending": (a.get("identity_change") or {}).get("status") == "pending", **_subscription(u)}


@router.get("/agents")
async def list_agents(ctx: Ctx = Depends(current_admin), q: str | None = Query(None, max_length=100), status: str | None = Query(None, max_length=20),
                      subscription: str | None = Query(None, max_length=20), page: int = Query(1, ge=1, le=10000), page_size: int = Query(15, ge=1, le=100)):
    f: dict = {"role": "agent"}
    if status in ("approved", "suspended"):
        f["status"] = status
    now = utcnow()
    if subscription == "active":
        f.update(subscription_status="active", subscription_expires_at={"$gt": now})
    elif subscription == "expired":
        f["subscription_expires_at"] = {"$lte": now}
    if status == "identity_change":
        ids = [a["agent_id"] for a in await approval_db().agent_applications.find({"identity_change.status": "pending"}, {"agent_id": 1}).to_list(None)]
        f["_id"] = {"$in": ids}
    if q:
        rx = contains_regex(q)
        ids = [a["agent_id"] for a in await approval_db().agent_applications.find({"$or": [{"district": rx}, {"city": rx}, {"agency_name": rx}]}, {"agent_id": 1}).limit(500).to_list(None)]
        f["$or"] = [{"full_name": rx}, {"mobile": rx}, {"email": rx}, {"agent_ref": rx}, {"_id": {"$in": ids}}]
    users = auth_db().users
    total = await users.count_documents(f)
    items = await users.find(f, {"password_hash": 0}).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size).to_list(None)
    apps = {a["agent_id"]: a for a in await approval_db().agent_applications.find({"agent_id": {"$in": [u["_id"] for u in items]}}).to_list(None)}
    return {"items": [_agent_row(u, apps.get(u["_id"], {})) for u in items], **paginate_meta(total, page, page_size)}


async def _agent_pair(agent_id: str):
    u = await auth_db().users.find_one({"_id": oid(agent_id, "Agent"), "role": "agent"}, {"password_hash": 0})
    a = await approval_db().agent_applications.find_one({"agent_id": u["_id"]}) if u else None
    if not u or not a:
        raise not_found("Agent")
    return u, a


@router.get("/agents/{agent_id}")
async def get_agent(agent_id: str, ctx: Ctx = Depends(current_admin)):
    u, a = await _agent_pair(agent_id)
    hist = await approval_db().agent_approval_history.find({"agent_id": u["_id"], "by": "admin"}).sort("created_at", -1).limit(50).to_list(None)
    out = _agent_row(u, a)
    out.update({k: a.get(k) for k in ("office_address", "alt_mobile", "years_experience", "rera_number", "reason")})
    out["application_id"] = sid(a["_id"])
    out["last_login_at"] = iso(u.get("last_login_at"))
    ic = a.get("identity_change")
    out["identity_change"] = {"requested": ic.get("requested"), "status": ic.get("status"), "requested_at": iso(ic.get("requested_at")),
                              "remarks": ic.get("remarks")} if ic else None
    return {"agent": out, "history": [{"action": h["action"], "status": h.get("status"), "remarks": h.get("remarks"),
                                       "by": h.get("admin_name") or h.get("by"), "created_at": iso(h["created_at"])} for h in hist]}


@router.get("/agents/{agent_id}/photo")
async def agent_photo(agent_id: str, ctx: Ctx = Depends(current_admin)):
    _, a = await _agent_pair(agent_id)
    if not a.get("photo_file_id"):
        raise not_found("File")
    return await stream_review(a["photo_file_id"])


async def _set_agent_status(ctx: Ctx, agent_id: str, new_status: str, action: str, allowed: tuple, reason: str | None = None) -> None:
    u, a = await _agent_pair(agent_id)
    if u.get("status") not in allowed:
        raise conflict("This action is not available for the agent's current status", "INVALID_TRANSITION", {"status": u.get("status")})
    now = utcnow()
    res = await auth_db().users.update_one({"_id": u["_id"], "role": "agent", "status": u.get("status")}, {"$set": {"status": new_status, "updated_at": now}})
    if res.modified_count != 1:
        raise conflict("The account was changed by someone else. Refresh and try again.", "STALE_RECORD")
    adb = approval_db()
    await adb.agent_applications.update_one({"_id": a["_id"]}, {"$set": {"status": new_status, "reason": reason, "updated_at": now}})
    if new_status == "suspended":
        await auth_service.revoke_all_sessions(u["_id"])  # immediate session invalidation
    await adb.agent_approval_history.insert_one({"application_id": a["_id"], "agent_id": u["_id"], "agent_ref": u.get("agent_ref"),
                                                 "agent_name": u.get("full_name"), "action": action, "status": new_status, "by": "admin",
                                                 "admin_id": ctx.user_id, "admin_name": ctx.user["full_name"], "remarks": reason, "created_at": now})
    await _audit(ctx, f"agent_{action}", "agent", u["_id"], reason or "")


@router.post("/agents/{agent_id}/suspend")
async def suspend_agent(agent_id: str, data: ReasonIn, ctx: Ctx = Depends(current_admin)):
    await _set_agent_status(ctx, agent_id, "suspended", "suspended", ("approved",), reason=data.reason)
    await _agent_event(oid(agent_id), "account_suspended", "Account suspended", f"Reason: {data.reason}", "/dashboard", params={"reason": data.reason})
    return await get_agent(agent_id, ctx)


@router.post("/agents/{agent_id}/reactivate")
async def reactivate_agent(agent_id: str, ctx: Ctx = Depends(current_admin)):
    await _set_agent_status(ctx, agent_id, "approved", "reactivated", ("suspended",))
    await _agent_event(oid(agent_id), "account_reactivated", "Account reactivated", "Your account has been reactivated.", "/dashboard")
    return await get_agent(agent_id, ctx)


@router.post("/agents/{agent_id}/identity-change/{decision}")
async def decide_identity_change(agent_id: str, decision: str, data: RemarksIn, ctx: Ctx = Depends(current_admin)):
    if decision not in ("approve", "reject"):
        raise not_found("Action")
    u, a = await _agent_pair(agent_id)
    ic = a.get("identity_change") or {}
    if ic.get("status") != "pending":
        raise conflict("There is no pending identity change", "NO_PENDING_IDENTITY_CHANGE")
    now = utcnow()
    adb = approval_db()
    if decision == "approve":
        req = ic["requested"]
        ors = [{k: v} for k, v in req.items() if k in ("email", "mobile")]
        if ors and await auth_db().users.find_one({"$or": ors, "_id": {"$ne": a["agent_id"]}}, {"_id": 1}):
            raise conflict("The requested email or mobile number is now used by another account", "ACCOUNT_EXISTS")
        extra = {"display_name_te": to_telugu(req["full_name"])} if "full_name" in req else {}
        await auth_db().users.update_one({"_id": a["agent_id"], "role": "agent"}, {"$set": {**req, **extra, "updated_at": now,
                                          **({"email_verified": False} if "email" in req else {}), **({"mobile_verified": False} if "mobile" in req else {})}})
        await adb.agent_applications.update_one({"_id": a["_id"]}, {"$set": {**req, "identity_change.status": "approved", "identity_change.reviewed_at": now,
                                                                              "identity_change.remarks": data.remarks, "updated_at": now}})
        await _agent_event(a["agent_id"], "identity_approved", "Identity change approved", "Your profile identity details were updated.", "/profile")
    else:
        await adb.agent_applications.update_one({"_id": a["_id"]}, {"$set": {"identity_change.status": "rejected", "identity_change.reviewed_at": now,
                                                                              "identity_change.remarks": data.remarks, "updated_at": now}})
        await _agent_event(a["agent_id"], "identity_rejected", "Identity change rejected", data.remarks or "Your identity change request was not approved.", "/profile", params={"remarks": data.remarks or ""})
    await adb.agent_approval_history.insert_one({"application_id": a["_id"], "agent_id": a["agent_id"], "agent_ref": a.get("agent_ref"), "agent_name": u.get("full_name"),
                                                 "action": f"identity_change_{decision}d", "status": u.get("status"), "by": "admin", "admin_id": ctx.user_id,
                                                 "admin_name": ctx.user["full_name"], "remarks": data.remarks, "created_at": now})
    await _audit(ctx, f"identity_change_{decision}", "agent", a["agent_id"], data.remarks or "")
    return await get_agent(agent_id, ctx)


# ------------------------------------------------------------------ password recovery (admin-mediated)

@router.get("/password-recovery")
async def list_recovery(ctx: Ctx = Depends(current_admin), status: str = Query("open", max_length=20)):
    f = {"status": {"$in": ["open", "code_issued"]}} if status == "open" else {}
    items = await approval_db().password_recovery_requests.find(f).sort("created_at", -1).limit(100).to_list(None)
    apps = {a["_id"]: a for a in await auth_db().users.find({"_id": {"$in": [i["user_id"] for i in items]}, "role": "agent"},
                                                             {"mobile": 1, "email": 1}).to_list(None)}
    return {"items": [{"id": sid(i["_id"]), "agent_ref": i["agent_ref"], "full_name": i["full_name"], "message": i.get("message"), "status": i["status"],
                       "mobile": apps.get(i["user_id"], {}).get("mobile"), "email": apps.get(i["user_id"], {}).get("email"),
                       "created_at": iso(i["created_at"]), "code_expires_at": iso(i.get("code_expires_at"))} for i in items]}


@router.post("/password-recovery/{req_id}/issue-code")
async def issue_recovery_code(req_id: str, ctx: Ctx = Depends(current_admin)):
    col = approval_db().password_recovery_requests
    r = await col.find_one({"_id": oid(req_id, "Request"), "status": {"$in": ["open", "code_issued"]}})
    if not r:
        raise not_found("Request")
    code = "-".join(secrets.token_hex(2).upper() for _ in range(3))  # e.g. 4F2A-91C0-7B3E
    expires = utcnow() + timedelta(hours=24)
    await col.update_one({"_id": r["_id"]}, {"$set": {"status": "code_issued", "code_hash": hash_token(code), "code_expires_at": expires,
                                                      "issued_by": ctx.user_id, "failed_attempts": 0}})
    await _audit(ctx, "recovery_code_issued", "password_recovery", r["_id"], r["agent_ref"])
    return {"code": code, "expires_at": iso(expires),
            "message": "Share this one-time code with the agent only after verifying their identity through their registered contact details. It is shown only once."}


@router.post("/password-recovery/{req_id}/dismiss")
async def dismiss_recovery(req_id: str, ctx: Ctx = Depends(current_admin)):
    await approval_db().password_recovery_requests.update_one({"_id": oid(req_id, "Request")}, {"$set": {"status": "dismissed"}, "$unset": {"code_hash": ""}})
    await _audit(ctx, "recovery_dismissed", "password_recovery", oid(req_id))
    return {"ok": True}


# ------------------------------------------------------------------ plan submissions

def _sub_brief(s: dict) -> dict:
    return {"id": sid(s["_id"]), "plan_ref": s.get("plan_ref"), "title": s["title"], "category": s.get("category"), "agent_ref": s.get("agent_ref"),
            "agent_name": s.get("agent_name"), "version": s["version"], "status": s["status"], "submitted_at": iso(s.get("submitted_at")),
            "reviewed_at": iso(s.get("reviewed_at")), "is_resubmission": s.get("is_resubmission", False)}


async def _get_sub(sub_id: str) -> dict:
    s = await approval_db().plan_submissions.find_one({"_id": oid(sub_id, "Submission")})
    if not s:
        raise not_found("Submission")
    return s


@router.get("/plan-submissions")
async def list_submissions(ctx: Ctx = Depends(current_admin), status: str | None = Query(None, max_length=20), q: str | None = Query(None, max_length=100),
                           page: int = Query(1, ge=1, le=10000), page_size: int = Query(15, ge=1, le=100)):
    f: dict = {}
    if status == "pending":
        f["status"] = {"$in": ["in_process", "under_review"]}
    elif status:
        f["status"] = status
    if q:
        rx = contains_regex(q)
        f["$or"] = [{"title": rx}, {"plan_ref": rx}, {"agent_ref": rx}, {"agent_name": rx}]
    col = approval_db().plan_submissions
    total = await col.count_documents(f)
    items = await col.find(f).sort("submitted_at", -1).skip((page - 1) * page_size).limit(page_size).to_list(None)
    return {"items": [_sub_brief(s) for s in items], **paginate_meta(total, page, page_size)}


@router.get("/plan-submissions/{sub_id}")
async def get_submission(sub_id: str, ctx: Ctx = Depends(current_admin)):
    s = await _get_sub(sub_id)
    adb = approval_db()
    reviews = await adb.plan_reviews.find({"submission_id": s["_id"]}).sort("created_at", -1).to_list(None)
    others = await adb.plan_submissions.find({"agent_id": s["agent_id"], "plan_id": s["plan_id"]}, {"version": 1, "status": 1, "submitted_at": 1, "review_remarks": 1}).sort("version", -1).to_list(None)
    out = _sub_brief(s)
    out.update(location=s.get("location"), description=s.get("description"), submission_remarks=s.get("submission_remarks"),
               review_remarks=s.get("review_remarks"), filename=s.get("filename"), content_type=s.get("content_type"), size=s.get("size"),
               file_url=f"/api/v1/admin/plan-submissions/{sid(s['_id'])}/file", catalogue=_catalogue_out(s))
    return {"submission": out,
            "history": [{"action": r["action"], "status": r.get("status"), "remarks": r.get("remarks"), "by": r.get("admin_name") or r.get("by"),
                         "created_at": iso(r["created_at"])} for r in reviews],
            "versions": [{"id": sid(o["_id"]), "version": o["version"], "status": o["status"], "submitted_at": iso(o.get("submitted_at")),
                          "review_remarks": o.get("review_remarks")} for o in others]}


@router.get("/plan-submissions/{sub_id}/file")
async def submission_file(sub_id: str, download: bool = False, ctx: Ctx = Depends(current_admin)):
    s = await _get_sub(sub_id)
    return await stream_review(s["file_id"], download=download)


async def _decide_plan(ctx: Ctx, sub_id: str, new_status: str, allowed: tuple, remarks: str | None, catalogue: CatalogueIn | None = None):
    s = await _get_sub(sub_id)
    if s["status"] not in allowed:
        raise conflict(f"Submission is already {s['status'].replace('_', ' ')}", "INVALID_TRANSITION", {"status": s["status"]})
    now = utcnow()
    upd = {"status": new_status, "updated_at": now}
    if new_status in ("approved", "rejected"):
        upd.update(reviewed_at=now, reviewed_by=ctx.user_id, review_remarks=remarks)
    if new_status == "approved":
        cat = catalogue or CatalogueIn(title=s["title"], category=s.get("category") or "other", location=s.get("location"), published=True)
        upd["catalogue"] = _clean_catalogue(cat, s, now)
    adb = approval_db()
    res = await adb.plan_submissions.update_one({"_id": s["_id"], "status": s["status"]}, {"$set": upd})
    if res.modified_count != 1:
        raise conflict("The submission was changed by someone else. Refresh and try again.", "STALE_RECORD")
    await adb.plan_reviews.insert_one({"submission_id": s["_id"], "agent_id": s["agent_id"], "action": new_status, "status": new_status,
                                       "remarks": remarks, "by": "admin", "admin_id": ctx.user_id, "admin_name": ctx.user["full_name"], "created_at": now})
    await _audit(ctx, f"plan_{new_status}", "plan_submission", s["_id"], remarks or "")
    titles = {"under_review": "Plan under review", "approved": "Plan approved", "rejected": "Plan rejected"}
    msg = f"{s['title']} (v{s['version']})" + (f" — {remarks}" if remarks else "")
    await _agent_event(s["agent_id"], f"plan_{new_status}", titles[new_status], msg, f"/plans/{s['plan_id']}", category="plan_updates",
                       params={"title": s["title"], "version": s["version"], "remarks": remarks or ""})
    return await get_submission(sub_id, ctx)


@router.post("/plan-submissions/{sub_id}/review")
async def mark_plan_review(sub_id: str, data: RemarksIn, ctx: Ctx = Depends(current_admin)):
    return await _decide_plan(ctx, sub_id, "under_review", ("in_process",), data.remarks)


@router.post("/plan-submissions/{sub_id}/approve")
async def approve_plan(sub_id: str, data: ApproveIn, ctx: Ctx = Depends(current_admin)):
    return await _decide_plan(ctx, sub_id, "approved", ("in_process", "under_review"), data.remarks, data.catalogue)


@router.patch("/plan-submissions/{sub_id}/catalogue")
async def update_catalogue(sub_id: str, data: CatalogueIn, ctx: Ctx = Depends(current_admin)):
    s = await _get_sub(sub_id)
    if s["status"] != "approved":
        raise conflict("Only approved plans can be listed in the catalogue", "INVALID_STATUS")
    await approval_db().plan_submissions.update_one({"_id": s["_id"]}, {"$set": {"catalogue": _clean_catalogue(data, s, utcnow())}})
    await _audit(ctx, "catalogue_updated" if data.published else "catalogue_unpublished", "plan_submission", s["_id"], data.title)
    return await get_submission(sub_id, ctx)


# ------------------------------------------------------------------ property plan view requests

def _vr_out(r: dict) -> dict:
    return {"id": sid(r["_id"]), "request_ref": r.get("request_ref"), "status": r["status"], "reason": r.get("reason"), "remarks": r.get("remarks"),
            "requester_ref": r.get("requester_ref"), "requester_name": r.get("requester_name"), "plan_ref": r.get("plan_ref"),
            "title": r.get("title"), "version": r.get("version"), "submission_id": sid(r["submission_id"]),
            "created_at": iso(r["created_at"]), "decided_at": iso(r.get("decided_at"))}


async def _get_vr(req_id: str) -> dict:
    r = await approval_db().plan_view_requests.find_one({"_id": oid(req_id, "Request")})
    if not r:
        raise not_found("Request")
    return r


@router.get("/plan-view-requests")
async def list_view_requests(ctx: Ctx = Depends(current_admin), status: str | None = Query(None, max_length=20), q: str | None = Query(None, max_length=100),
                             page: int = Query(1, ge=1, le=10000), page_size: int = Query(15, ge=1, le=100)):
    f: dict = {}
    if status in ("pending", "approved", "rejected", "revoked"):
        f["status"] = status
    if q:
        rx = contains_regex(q)
        f["$or"] = [{"request_ref": rx}, {"plan_ref": rx}, {"title": rx}, {"requester_ref": rx}, {"requester_name": rx}]
    col = approval_db().plan_view_requests
    total = await col.count_documents(f)
    items = await col.find(f).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size).to_list(None)
    counts = {r["_id"]: r["n"] for r in await (await col.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])).to_list(None)}
    return {"items": [_vr_out(r) for r in items], "status_counts": counts, **paginate_meta(total, page, page_size)}


@router.get("/plan-view-requests/{req_id}")
async def get_view_request(req_id: str, ctx: Ctx = Depends(current_admin)):
    r = await _get_vr(req_id)
    hist = await approval_db().plan_view_history.find({"request_id": r["_id"]}).sort("created_at", -1).to_list(None)
    return {"request": _vr_out(r), "history": [{"action": h["action"], "status": h["status"], "remarks": h.get("remarks"), "by": h.get("by_name"),
                                                "created_at": iso(h["created_at"])} for h in hist]}


async def _decide_view(ctx: Ctx, req_id: str, new_status: str, allowed: tuple, remarks: str | None):
    r = await _get_vr(req_id)
    if r["status"] not in allowed:
        raise conflict("This action is not available for the request's current status", "INVALID_TRANSITION", {"status": r["status"]})
    now = utcnow()
    adb = approval_db()
    res = await adb.plan_view_requests.update_one({"_id": r["_id"], "status": r["status"]},
                                                  {"$set": {"status": new_status, "remarks": remarks, "decided_at": now, "decided_by": ctx.user_id}})
    if res.modified_count != 1:
        raise conflict("The request was changed by someone else. Refresh and try again.", "STALE_RECORD")
    # Grants are per agent AND per approved submission (one plan version); never shared or carried to later versions.
    key = {"submission_id": r["submission_id"], "agent_id": r["requester_id"]}
    if new_status == "approved":
        await adb.plan_access_grants.update_one(key, {"$set": {"active": True, "request_id": r["_id"], "granted_at": now, "granted_by": ctx.user_id},
                                                      "$unset": {"revoked_at": ""}}, upsert=True)
    elif new_status == "revoked":
        await adb.plan_access_grants.update_one({**key, "request_id": r["_id"]}, {"$set": {"active": False, "revoked_at": now}})
    await adb.plan_view_history.insert_one({"request_id": r["_id"], "action": new_status, "status": new_status, "remarks": remarks,
                                            "by_name": ctx.user["full_name"], "subject": f"{r.get('title')} ({r.get('plan_ref')} v{r.get('version')}) · {r.get('requester_ref')}",
                                            "created_at": now})
    await _audit(ctx, f"plan_view_{new_status}", "plan_view_request", r["_id"], remarks or "")
    titles = {"approved": "View request approved", "rejected": "View request rejected", "revoked": "Plan access revoked"}
    await _agent_event(r["requester_id"], f"plan_view_{new_status}", titles[new_status], f"{r.get('title')} ({r.get('plan_ref')})" + (f" — {remarks}" if remarks else ""),
                       "/plans?tab=requests", category="plan_updates", params={"title": r.get("title"), "ref": r.get("plan_ref"), "remarks": remarks or ""})
    return await get_view_request(req_id, ctx)


@router.post("/plan-view-requests/{req_id}/approve")
async def approve_view_request(req_id: str, data: RemarksIn, ctx: Ctx = Depends(current_admin)):
    return await _decide_view(ctx, req_id, "approved", ("pending",), data.remarks)


@router.post("/plan-view-requests/{req_id}/reject")
async def reject_view_request(req_id: str, data: ReasonIn, ctx: Ctx = Depends(current_admin)):
    return await _decide_view(ctx, req_id, "rejected", ("pending",), data.reason)


@router.post("/plan-view-requests/{req_id}/revoke")
async def revoke_view_request(req_id: str, data: ReasonIn, ctx: Ctx = Depends(current_admin)):
    return await _decide_view(ctx, req_id, "revoked", ("approved",), data.reason)


@router.post("/plan-submissions/{sub_id}/reject")
async def reject_plan(sub_id: str, data: ReasonIn, ctx: Ctx = Depends(current_admin)):
    return await _decide_plan(ctx, sub_id, "rejected", ("in_process", "under_review"), data.reason)


# ------------------------------------------------------------------ approval history

@router.get("/approval-history")
async def approval_history(ctx: Ctx = Depends(current_admin), type: str = Query("all", max_length=10), page: int = Query(1, ge=1, le=1000),
                           page_size: int = Query(20, ge=1, le=100)):
    adb = approval_db()
    limit = page * page_size
    rows = []
    if type in ("all", "agent"):
        for h in await adb.agent_approval_history.find({"by": "admin"}).sort("created_at", -1).limit(limit).to_list(None):
            rows.append({"type": "agent", "action": h["action"], "status": h.get("status"), "subject": f"{h.get('agent_name') or ''} ({h.get('agent_ref')})",
                         "remarks": h.get("remarks"), "by": h.get("admin_name"), "link": f"/admin/agents/{h['agent_id']}", "created_at": h["created_at"]})
    if type in ("all", "plan"):
        reviews = await adb.plan_reviews.find({"by": "admin"}).sort("created_at", -1).limit(limit).to_list(None)
        subs = {s["_id"]: s for s in await adb.plan_submissions.find({"_id": {"$in": [r["submission_id"] for r in reviews]}},
                                                                    {"title": 1, "version": 1, "agent_ref": 1}).to_list(None)}
        for r in reviews:
            s = subs.get(r["submission_id"], {})
            rows.append({"type": "plan", "action": r["action"], "status": r.get("status"), "subject": f"{s.get('title', '')} v{s.get('version', '')} ({s.get('agent_ref', '')})",
                         "remarks": r.get("remarks"), "by": r.get("admin_name"), "link": f"/admin/plan-approvals/{r['submission_id']}", "created_at": r["created_at"]})
    if type in ("all", "view"):
        for h in await adb.plan_view_history.find({}).sort("created_at", -1).limit(limit).to_list(None):
            rows.append({"type": "view", "action": h["action"], "status": h["status"], "subject": h.get("subject"), "remarks": h.get("remarks"),
                         "by": h.get("by_name"), "link": f"/admin/plan-view-requests/{h['request_id']}", "created_at": h["created_at"]})
    rows.sort(key=lambda x: x["created_at"], reverse=True)
    total_agent = await adb.agent_approval_history.count_documents({"by": "admin"}) if type in ("all", "agent") else 0
    total_plan = await adb.plan_reviews.count_documents({"by": "admin"}) if type in ("all", "plan") else 0
    total_plan += await adb.plan_view_history.count_documents({}) if type in ("all", "view") else 0
    page_rows = rows[(page - 1) * page_size: page * page_size]
    for r in page_rows:
        r["created_at"] = iso(r["created_at"])
    return {"items": page_rows, **paginate_meta(total_agent + total_plan, page, page_size)}


