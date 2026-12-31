from dataclasses import dataclass
from datetime import timedelta

from bson import ObjectId
from fastapi import Request

from app.core.errors import AppError
from app.core.security import constant_compare, hash_token
from app.database.mongo import auth_db
from app.utils.common import utcnow

AGENT_COOKIE, AGENT_CSRF = "cre_session", "cre_csrf"
ADMIN_COOKIE, ADMIN_CSRF = "cre_admin_session", "cre_admin_csrf"
UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


@dataclass
class Ctx:
    user: dict
    session: dict

    @property
    def user_id(self) -> ObjectId:
        return self.user["_id"]

    @property
    def agent_id(self) -> ObjectId:
        # Ownership is ALWAYS derived from the authenticated session, never from client input.
        return self.user["_id"]


def bearer_token(request: Request) -> str:
    """Session token sent by the native mobile app (Authorization: Bearer ...); browsers use the cookie."""
    h = request.headers.get("authorization", "")
    return h[7:].strip() if h[:7].lower() == "bearer " else ""


def _unauth(msg="Please sign in to continue"):
    return AppError(401, "UNAUTHENTICATED", msg)


async def _load(request: Request, cookie: str, role: str) -> Ctx:
    token = request.cookies.get(cookie) or (bearer_token(request) if role == "agent" else "")
    if not token or len(token) > 200:
        raise _unauth()
    now = utcnow()
    db = auth_db()
    session = await db.sessions.find_one({"token_hash": hash_token(token), "role": role, "revoked": {"$ne": True}})
    if not session or session["expires_at"] <= now:
        raise AppError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.")
    if request.method in UNSAFE:
        header = request.headers.get("x-csrf-token", "")
        if not header or not constant_compare(header, session["csrf_token"]):
            raise AppError(403, "CSRF_FAILED", "Security token missing or invalid. Refresh the page and try again.")
    user = await db.users.find_one({"_id": session["user_id"], "role": role})
    if not user or user.get("disabled"):
        raise _unauth()
    if now - session.get("last_seen", now) > timedelta(minutes=5):
        await db.sessions.update_one({"_id": session["_id"]}, {"$set": {"last_seen": now}})
    return Ctx(user=user, session=session)


async def approved_agent(request: Request) -> Ctx:
    """Signed-in agent whose account is active. Checked on every request so that a suspended
    agent loses access immediately, even with an existing session."""
    ctx = await _load(request, AGENT_COOKIE, "agent")
    if ctx.user.get("status") != "approved":
        raise AppError(403, "ACCOUNT_SUSPENDED", "Your account is suspended. Please contact the administrator.")
    from app.utils.files import current_owner
    current_owner.set(ctx.agent_id)  # staged upload parts are read only for this agent
    return ctx


# Registration no longer needs approval: every agent endpoint requires an active account.
current_agent = approved_agent


async def current_admin_any(request: Request) -> Ctx:
    return await _load(request, ADMIN_COOKIE, "admin")


async def current_admin(request: Request) -> Ctx:
    """Admin APIs stay blocked until the initial password has been replaced (backend-controlled flag)."""
    ctx = await _load(request, ADMIN_COOKIE, "admin")
    if ctx.user.get("must_change_password"):
        raise AppError(403, "PASSWORD_SETUP_REQUIRED", "Set a new password before using the administrator portal")
    return ctx
