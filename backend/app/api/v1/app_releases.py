"""Android APK release metadata (direct APK distribution, no app store).

Public:  GET /app/version            -> the latest active Android release (no secrets, no signing data)
Admin:   GET/POST /admin/app-releases, POST /admin/app-releases/{id}/activate, POST /admin/app-releases/{id}/notify

Release metadata lives in the approval database (`app_releases`). Only one release is active at a time.
"""
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import Field, HttpUrl, StringConstraints

from app.core.errors import AppError, not_found
from app.database.mongo import approval_db, auth_db
from app.dependencies.auth import Ctx, current_admin
from app.schemas.common import Strict
from app.utils.common import iso, oid, sid, utcnow

router = APIRouter(tags=["app"])

UPDATE_TITLE = "Chaganti Real Estate Update Available"
UPDATE_MESSAGE = ("A new version is available with improved Settings, simplified notifications and an enhanced password change experience. "
                  "Update now to enjoy the latest improvements.")


class ReleaseIn(Strict):
    version: Annotated[str, StringConstraints(pattern=r"^\d+\.\d+\.\d+$")]
    version_code: Annotated[int, Field(ge=1)]
    min_supported_version_code: Annotated[int, Field(ge=1)] = 1
    download_url: HttpUrl
    size_bytes: Annotated[int, Field(ge=1)]
    sha256: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
    release_date: datetime | None = None
    notes_en: Annotated[str, StringConstraints(max_length=1000)] = ""
    notes_te: Annotated[str, StringConstraints(max_length=1000)] = ""
    mandatory: bool = False


def _out(r: dict) -> dict:
    return {"id": sid(r["_id"]), "platform": r["platform"], "version": r["version"], "version_code": r["version_code"],
            "min_supported_version_code": r.get("min_supported_version_code", 1), "download_url": r["download_url"],
            "size_bytes": r.get("size_bytes"), "sha256": r.get("sha256"), "release_date": iso(r.get("release_date")),
            "notes": {"en": r.get("notes_en", ""), "te": r.get("notes_te", "")}, "mandatory": bool(r.get("mandatory")),
            "active": bool(r.get("active"))}


async def create_release(data: dict) -> dict:
    """Store a release as inactive. Activate it only after the APK download has been verified."""
    if await approval_db().app_releases.find_one({"platform": "android", "version_code": data["version_code"]}):
        raise AppError(409, "RELEASE_EXISTS", "A release with this version code already exists")
    doc = {**data, "platform": "android", "download_url": str(data["download_url"]), "release_date": data.get("release_date") or utcnow(),
           "active": False, "created_at": utcnow(), "updated_at": utcnow()}
    res = await approval_db().app_releases.insert_one(doc)
    doc["_id"] = res.inserted_id
    return doc


async def activate_release(release_id) -> dict:
    adb = approval_db()
    r = await adb.app_releases.find_one({"_id": release_id})
    if not r:
        raise not_found("Release")
    await adb.app_releases.update_many({"platform": r["platform"], "_id": {"$ne": r["_id"]}}, {"$set": {"active": False, "updated_at": utcnow()}})
    await adb.app_releases.update_one({"_id": r["_id"]}, {"$set": {"active": True, "activated_at": utcnow(), "updated_at": utcnow()}})
    r["active"] = True
    return r


async def notify_agents(release: dict) -> int:
    """Queue one in-app notification per approved agent through the existing agent_events outbox.

    The message also carries the download link in plain text, because app version 1.0.0 cannot open links
    from a notification. Category `app_updates` is independent of the agent's optional notification switch.
    """
    if not release.get("active"):
        raise AppError(400, "RELEASE_NOT_ACTIVE", "Activate the release before notifying agents")
    adb = approval_db()
    now = utcnow()
    agents = await auth_db().users.find({"role": "agent", "status": "approved"}, {"_id": 1}).to_list(None)
    docs = []
    for a in agents:
        if await adb.agent_events.find_one({"agent_id": a["_id"], "kind": "app_update", "params.version_code": release["version_code"]}, {"_id": 1}):
            continue
        docs.append({"agent_id": a["_id"], "kind": "app_update", "title": UPDATE_TITLE,
                     "message": f"{UPDATE_MESSAGE} Download: {release['download_url']}", "link": release["download_url"],
                     "params": {"version": release["version"], "version_code": release["version_code"], "url": release["download_url"]},
                     "category": "app_updates", "delivered": False, "created_at": now})
    if docs:
        await adb.agent_events.insert_many(docs)
    await adb.app_releases.update_one({"_id": release["_id"]}, {"$set": {"notified_at": now, "notified_count": len(docs)}})
    return len(docs)


@router.get("/app/version")
async def latest_version(platform: str = Query("android", pattern="^android$"), version_code: int | None = Query(None, ge=1)):
    """Public and unauthenticated so the app can check before sign-in. Returns no release when none is active."""
    r = await approval_db().app_releases.find_one({"platform": platform, "active": True}, sort=[("version_code", -1)])
    if not r:
        return {"release": None, "update_available": False, "update_required": False}
    out = _out(r)
    return {"release": out,
            "update_available": version_code is not None and version_code < r["version_code"],
            "update_required": version_code is not None and (bool(r.get("mandatory")) and version_code < r["version_code"]
                                                             or version_code < r.get("min_supported_version_code", 1))}


@router.get("/admin/app-releases")
async def list_releases(ctx: Ctx = Depends(current_admin)):
    rows = await approval_db().app_releases.find({}).sort("version_code", -1).to_list(50)
    return {"items": [_out(r) for r in rows]}


@router.post("/admin/app-releases")
async def add_release(data: ReleaseIn, ctx: Ctx = Depends(current_admin)):
    return _out(await create_release(data.model_dump()))


@router.post("/admin/app-releases/{release_id}/activate")
async def activate(release_id: str, ctx: Ctx = Depends(current_admin)):
    return _out(await activate_release(oid(release_id, "Release")))


@router.post("/admin/app-releases/{release_id}/notify")
async def notify(release_id: str, ctx: Ctx = Depends(current_admin)):
    r = await approval_db().app_releases.find_one({"_id": oid(release_id, "Release")})
    if not r:
        raise not_found("Release")
    return {"notified": await notify_agents(r)}
