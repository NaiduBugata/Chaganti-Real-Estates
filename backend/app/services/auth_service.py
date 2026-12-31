from datetime import timedelta

from fastapi import Request, Response
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.services.preferences import DEFAULT_PREFERENCES
from app.core.config import get_settings
from app.core.errors import AppError, bad_request, conflict
from app.core.security import hash_password, hash_token, needs_rehash, new_token, verify_password
from app.database.mongo import approval_db, auth_db
from app.dependencies.auth import ADMIN_COOKIE, ADMIN_CSRF, AGENT_COOKIE, AGENT_CSRF, bearer_token
from app.repositories.owned import AgentRepo
from app.services.agent_events import DEFAULT_NOTIFICATION_PREFS, log_activity
from app.utils import rate_limit
from app.utils.common import add_months, normalize_mobile, utcnow
from app.utils.transliterate import to_telugu


def _cookie_names(role: str):
    return (ADMIN_COOKIE, ADMIN_CSRF) if role == "admin" else (AGENT_COOKIE, AGENT_CSRF)


async def create_session(response: Response, request: Request, user: dict) -> str:
    s = get_settings()
    token, csrf = new_token(32), new_token(24)
    now = utcnow()
    expires = now + timedelta(hours=s.SESSION_EXPIRY_HOURS)
    await auth_db().sessions.insert_one({
        "token_hash": hash_token(token), "csrf_token": csrf, "user_id": user["_id"], "role": user["role"],
        "created_at": now, "last_seen": now, "expires_at": expires,
        "ip": rate_limit.client_ip(request), "user_agent": (request.headers.get("user-agent") or "")[:200],
    })
    # The native mobile app cannot rely on cookies; its login routes return these values in the body instead.
    request.state.session_token, request.state.csrf_token = token, csrf
    cookie, csrf_cookie = _cookie_names(user["role"])
    max_age = s.SESSION_EXPIRY_HOURS * 3600
    response.set_cookie(cookie, token, max_age=max_age, httponly=True, secure=s.COOKIE_SECURE, samesite="lax", path="/")
    # CSRF token is readable by the SPA and must be echoed in X-CSRF-Token (bound to the session server-side).
    response.set_cookie(csrf_cookie, csrf, max_age=max_age, httponly=False, secure=s.COOKIE_SECURE, samesite="strict", path="/")
    return csrf


def clear_cookies(response: Response, role: str) -> None:
    for name in _cookie_names(role):
        response.delete_cookie(name, path="/")


async def revoke_session(request: Request, role: str) -> None:
    cookie, _ = _cookie_names(role)
    token = request.cookies.get(cookie) or (bearer_token(request) if role == "agent" else "")
    if token:
        await auth_db().sessions.delete_one({"token_hash": hash_token(token)})


async def revoke_all_sessions(user_id, except_session_id=None) -> None:
    filt = {"user_id": user_id}
    if except_session_id is not None:
        filt["_id"] = {"$ne": except_session_id}
    await auth_db().sessions.delete_many(filt)


async def _next_agent_ref() -> str:
    doc = await auth_db().counters.find_one_and_update({"_id": "agent_ref"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER)
    return f"CRE-AG-{doc['seq']:05d}"


INITIAL_ACCESS_MONTHS = 2


def subscription_fields(start) -> dict:
    """Internal access period (shown only in the administrator portal). Expiry is not enforced yet."""
    return {"subscription_status": "active", "subscription_type": "initial", "subscription_started_at": start,
            "subscription_expires_at": add_months(start, INITIAL_ACCESS_MONTHS)}


def application_snapshot(data: dict) -> dict:
    """Registry details visible to the administrator (no business records)."""
    keys = ["full_name", "state", "district", "city", "agency_name", "office_address", "alt_mobile", "years_experience", "rera_number"]
    return {k: data.get(k) for k in keys}


async def register_agent(data, request: Request, response: Response) -> dict:
    ip = rate_limit.client_ip(request)
    await rate_limit.check(f"register:{ip}", 10, 3600)
    db = auth_db()
    email = data.email.lower()
    from app.services.account_deletion import finish_pending_deletion
    await finish_pending_deletion({"$or": [{"email": email}, {"mobile": data.mobile}]})
    if await db.users.find_one({"$or": [{"email": email}, {"mobile": data.mobile}]}, {"_id": 1}):
        raise conflict("An account with this email or mobile number already exists", "ACCOUNT_EXISTS")
    now = utcnow()
    user = {
        "role": "agent", "full_name": data.full_name, "email": email, "mobile": data.mobile,
        "password_hash": hash_password(data.password), "status": "approved", "agent_ref": await _next_agent_ref(),
        "email_verified": False, "mobile_verified": False, "created_at": now, "updated_at": now, "password_changed_at": now,
        "preferences": dict(DEFAULT_PREFERENCES), "display_name_te": to_telugu(data.full_name), **subscription_fields(now),
    }
    try:
        res = await db.users.insert_one(user)
    except DuplicateKeyError:
        raise conflict("An account with this email or mobile number already exists", "ACCOUNT_EXISTS")
    user["_id"] = res.inserted_id
    fields = data.model_dump(exclude={"password", "confirm_password", "accept_terms", "email", "mobile"})
    try:
        repo = AgentRepo(user["_id"])
        await repo.agent_profiles.insert({**fields, "email": email, "mobile": data.mobile, "agent_ref": user["agent_ref"],
                                          "photo_file_id": None, "preferences": {"notifications": DEFAULT_NOTIFICATION_PREFS}})
        await approval_db().agent_applications.insert_one({
            "agent_id": user["_id"], "agent_ref": user["agent_ref"], "email": email, "mobile": data.mobile, **application_snapshot(fields),
            "email_verified": False, "mobile_verified": False, "status": "approved", "submitted_at": now, "updated_at": now,
            "terms_accepted_at": now, "registered_at": now})
        await approval_db().admin_notifications.insert_one({"kind": "agent_registered", "title": "New agent registered",
                                                            "message": f"{data.full_name} ({user['agent_ref']}) registered",
                                                            "params": {"name": data.full_name, "ref": user["agent_ref"]},
                                                            "link": f"/admin/agents/{user['_id']}", "read": False, "created_at": now})
        await log_activity(repo, "registered", "account", user["_id"], "Account registered")
    except Exception:
        # compensate partially-created records (standalone MongoDB has no multi-document transactions)
        await db.users.delete_one({"_id": user["_id"]})
        await AgentRepo(user["_id"]).agent_profiles.delete_many({})
        await approval_db().agent_applications.delete_one({"agent_id": user["_id"]})
        raise
    await create_session(response, request, user)
    return user


def _find_identifier(identifier: str) -> dict:
    ident = identifier.strip()
    if "@" in ident:
        return {"email": ident.lower()}
    return {"mobile": normalize_mobile(ident)}


async def login(identifier: str, password: str, role: str, request: Request, response: Response) -> dict:
    ip = rate_limit.client_ip(request)
    key = f"login:{role}:{ip}:{identifier.lower()}"
    await rate_limit.check(f"login-ip:{ip}", 40, 900)
    await rate_limit.check(key, 8, 900)
    user = await auth_db().users.find_one({**_find_identifier(identifier), "role": role})
    ok = verify_password(user.get("password_hash") if user else None, password)
    if user and user.get("status") == "deleting":  # finish an interrupted deletion; the account no longer exists
        from app.services.account_deletion import purge_agent
        await purge_agent(user)
        user = None
    if not user or not ok or user.get("disabled"):
        raise AppError(401, "INVALID_CREDENTIALS", "Invalid credentials")
    if user.get("status") == "suspended":
        raise AppError(403, "ACCOUNT_SUSPENDED", "Your account is suspended. Please contact the administrator.")
    await rate_limit.reset(key)
    if needs_rehash(user["password_hash"]):
        await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": hash_password(password)}})
    await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"last_login_at": utcnow()}})
    await create_session(response, request, user)
    return user


RECENT_AUTH_SECONDS = 10 * 60


def has_recent_auth(session: dict | None) -> bool:
    """True when this session signed in, or re-confirmed the password, within the last 10 minutes."""
    times = [t for t in ((session or {}).get("created_at"), (session or {}).get("reauth_at")) if t]
    return bool(times) and utcnow() - max(times) <= timedelta(seconds=RECENT_AUTH_SECONDS)


def require_recent_auth(ctx) -> None:
    if not has_recent_auth(ctx.session):
        raise AppError(403, "REAUTH_REQUIRED", "Please confirm your current password to continue.")


async def reauthenticate(ctx, password: str, request: Request) -> None:
    """Re-confirm the password for this session only. Rate limited per account and per IP."""
    await rate_limit.check(f"reauth:{ctx.user_id}", 5, 900)
    await rate_limit.check(f"reauth-ip:{rate_limit.client_ip(request)}", 30, 900)
    if not verify_password(ctx.user.get("password_hash"), password):
        raise bad_request("Current password is incorrect", "INVALID_PASSWORD")
    await rate_limit.reset(f"reauth:{ctx.user_id}")
    now = utcnow()
    await auth_db().sessions.update_one({"_id": ctx.session["_id"]}, {"$set": {"reauth_at": now}})
    ctx.session["reauth_at"] = now


async def change_password(ctx, current: str | None, new: str, request: Request | None = None) -> None:
    if request is not None:
        await rate_limit.check(f"password-change:{ctx.user_id}", 5, 3600)
    if current is not None:
        if not verify_password(ctx.user.get("password_hash"), current):
            raise bad_request("Current password is incorrect", "INVALID_PASSWORD")
    else:
        require_recent_auth(ctx)
    if verify_password(ctx.user.get("password_hash"), new):
        raise bad_request("New password must be different from the current password", "SAME_PASSWORD")
    await auth_db().users.update_one({"_id": ctx.user_id}, {"$set": {"password_hash": hash_password(new), "password_changed_at": utcnow(), "updated_at": utcnow()}})
    await revoke_all_sessions(ctx.user_id, except_session_id=ctx.session["_id"])


async def request_recovery(identifier: str, message: str | None, request: Request) -> None:
    ip = rate_limit.client_ip(request)
    await rate_limit.check(f"recovery:{ip}", 5, 3600)
    user = await auth_db().users.find_one({**_find_identifier(identifier), "role": "agent"}, {"_id": 1, "agent_ref": 1, "full_name": 1})
    if not user:
        return  # generic response; do not reveal whether the account exists
    adb = approval_db()
    if await adb.password_recovery_requests.find_one({"user_id": user["_id"], "status": {"$in": ["open", "code_issued"]}}):
        return
    now = utcnow()
    res = await adb.password_recovery_requests.insert_one({"user_id": user["_id"], "agent_ref": user["agent_ref"], "full_name": user["full_name"],
                                                           "message": (message or "")[:300], "status": "open", "created_at": now})
    await adb.admin_notifications.insert_one({"kind": "password_recovery", "title": "Password recovery request",
                                              "message": f"{user['full_name']} ({user['agent_ref']}) requested password recovery",
                                              "params": {"name": user["full_name"], "ref": user["agent_ref"]},
                                              "link": "/admin/agents?tab=recovery", "read": False, "created_at": now, "ref_id": res.inserted_id})


async def complete_recovery(data, request: Request) -> None:
    ip = rate_limit.client_ip(request)
    await rate_limit.check(f"recovery-complete:{ip}", 10, 3600)
    user = await auth_db().users.find_one({**_find_identifier(data.identifier), "role": "agent"})
    generic = bad_request("Invalid or expired recovery code", "INVALID_RECOVERY_CODE")
    if not user:
        raise generic
    now = utcnow()
    req = await approval_db().password_recovery_requests.find_one({"user_id": user["_id"], "status": "code_issued", "code_expires_at": {"$gt": now}})
    if not req or req.get("code_hash") != hash_token(data.code.strip().upper()):
        if req:
            await approval_db().password_recovery_requests.update_one({"_id": req["_id"]}, {"$inc": {"failed_attempts": 1}})
            if req.get("failed_attempts", 0) + 1 >= 5:
                await approval_db().password_recovery_requests.update_one({"_id": req["_id"]}, {"$set": {"status": "expired"}})
        raise generic
    await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"password_hash": hash_password(data.new_password), "password_changed_at": now, "updated_at": now}})
    await approval_db().password_recovery_requests.update_one({"_id": req["_id"]}, {"$set": {"status": "completed", "completed_at": now}, "$unset": {"code_hash": ""}})
    await revoke_all_sessions(user["_id"])
