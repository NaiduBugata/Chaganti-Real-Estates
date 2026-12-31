from fastapi import APIRouter, Depends, Request, Response

from app.dependencies.auth import Ctx, current_agent
from app.core.errors import AppError
from app.repositories.owned import AgentRepo
from app.schemas.auth import DeleteAccountIn, LoginIn, PasswordChangeIn, ReauthIn, RecoveryCompleteIn, RecoveryRequestIn, RegisterIn
from app.services import auth_service
from app.services.preferences import LanguageIn, TourIn, account_prefs, set_language, set_tour
from app.utils.common import iso, sid

router = APIRouter(prefix="/auth", tags=["auth"])


async def agent_me(user: dict) -> dict:
    profile = await AgentRepo(user["_id"]).agent_profiles.find_one({}, {"photo_file_id": 1, "preferences": 1}) or {}
    return {
        "id": sid(user["_id"]), "role": "agent", "full_name": user["full_name"], "display_name_te": user.get("display_name_te"), "email": user["email"], "mobile": user["mobile"],
        "agent_ref": user.get("agent_ref"), "status": user["status"], "email_verified": user.get("email_verified", False),
        "mobile_verified": user.get("mobile_verified", False), "created_at": iso(user.get("created_at")),
        "photo_url": f"/api/v1/files/{profile['photo_file_id']}" if profile.get("photo_file_id") else None,
        "preferences": {**(profile.get("preferences") or {}), **account_prefs(user)},
    }


def mobile_session(request: Request) -> dict:
    """Session values for the native mobile app only (it sends X-Client-Platform: mobile); the web keeps using cookies."""
    if request.headers.get("x-client-platform", "").lower() != "mobile":
        return {}
    token = getattr(request.state, "session_token", None)
    return {"session": {"token": token, "csrf_token": request.state.csrf_token}} if token else {}


@router.post("/register", status_code=201)
async def register(data: RegisterIn, request: Request, response: Response):
    user = await auth_service.register_agent(data, request, response)
    return {"user": await agent_me(user), **mobile_session(request)}


@router.post("/login")
async def login(data: LoginIn, request: Request, response: Response):
    user = await auth_service.login(data.identifier, data.password, "agent", request, response)
    return {"user": await agent_me(user), **mobile_session(request)}


@router.post("/logout")
async def logout(request: Request, response: Response):
    await auth_service.revoke_session(request, "agent")
    auth_service.clear_cookies(response, "agent")
    return {"ok": True}


@router.get("/me")
async def me(ctx: Ctx = Depends(current_agent)):
    return {"user": await agent_me(ctx.user)}


@router.get("/preferences")
async def get_preferences(ctx: Ctx = Depends(current_agent)):
    return {"success": True, **account_prefs(ctx.user)}


@router.patch("/preferences/language")
async def update_language(data: LanguageIn, ctx: Ctx = Depends(current_agent)):
    return await set_language(ctx.user, data.language)


@router.patch("/preferences/tour")
async def update_tour(data: TourIn, ctx: Ctx = Depends(current_agent)):
    return await set_tour(ctx.user, data.completed)


@router.post("/password/change")
async def change_password(data: PasswordChangeIn, request: Request, ctx: Ctx = Depends(current_agent)):
    await auth_service.change_password(ctx, data.current_password, data.new_password, request)
    return {"ok": True, "message": "Password updated. Other sessions were signed out."}


@router.get("/recent-auth")
async def recent_auth(ctx: Ctx = Depends(current_agent)):
    """Lets the app decide whether to ask for the current password before a sensitive action."""
    return {"recent": auth_service.has_recent_auth(ctx.session)}


@router.post("/reauth")
async def reauth(data: ReauthIn, request: Request, ctx: Ctx = Depends(current_agent)):
    await auth_service.reauthenticate(ctx, data.password, request)
    return {"ok": True}


@router.post("/delete-account")
async def delete_account(data: DeleteAccountIn, response: Response, ctx: Ctx = Depends(current_agent)):
    """Permanently delete the signed-in agent's account. The agent comes from the session, never from the request body."""
    from app.services import account_deletion
    if data.confirm != "DELETE":
        raise AppError(400, "CONFIRMATION_REQUIRED", "Type DELETE to confirm.")
    auth_service.require_recent_auth(ctx)
    await account_deletion.delete_account(ctx.user)
    auth_service.clear_cookies(response, "agent")
    return {"ok": True}


@router.post("/password/recovery")
async def recovery(data: RecoveryRequestIn, request: Request):
    await auth_service.request_recovery(data.identifier, data.message, request)
    return {"ok": True, "message": "If an account exists, a recovery request has been sent to the administrator. "
                                   "After verifying your identity, the administrator will give you a one-time recovery code."}


@router.post("/password/recovery/complete")
async def recovery_complete(data: RecoveryCompleteIn, request: Request):
    await auth_service.complete_recovery(data, request)
    return {"ok": True, "message": "Password reset. You can now sign in with your new password."}


@router.get("/sessions")
async def sessions(ctx: Ctx = Depends(current_agent)):
    from app.database.mongo import auth_db
    items = await auth_db().sessions.find({"user_id": ctx.user_id}).sort("last_seen", -1).limit(20).to_list(None)
    return {"items": [{"id": sid(s["_id"]), "current": s["_id"] == ctx.session["_id"], "user_agent": s.get("user_agent"),
                       "created_at": iso(s["created_at"]), "last_seen": iso(s.get("last_seen")), "expires_at": iso(s["expires_at"])} for s in items]}


@router.post("/sessions/revoke-others")
async def revoke_others(ctx: Ctx = Depends(current_agent)):
    await auth_service.revoke_all_sessions(ctx.user_id, except_session_id=ctx.session["_id"])
    return {"ok": True}
