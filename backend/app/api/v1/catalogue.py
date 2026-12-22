"""Shared catalogue of approved property plans, and per-agent view requests.

Every signed-in agent sees catalogue METADATA only (CatalogueItem). The document and full details are
served only to: the uploading agent, or an agent holding an active grant for that exact approved
submission (one plan version). Checks run on every request, so a revoked grant stops access at once.
"""
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import StringConstraints
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.errors import AppError, conflict, not_found
from app.database.mongo import approval_db, auth_db
from app.dependencies.auth import Ctx, approved_agent
from app.models import constants as C
from app.schemas.common import Strict
from app.services.file_service import stream_review
from app.utils.common import contains_regex, iso, oid, paginate_meta, sid, utcnow

router = APIRouter(tags=["plan catalogue"])
PUBLISHED = {"status": "approved", "catalogue.published": True}


class ViewRequestIn(Strict):
    reason: Annotated[str, StringConstraints(max_length=300)] | None = None


def _meta(s: dict) -> dict:
    """Catalogue metadata only: no uploader details, description, document or file URL."""
    c = s.get("catalogue") or {}
    return {"id": sid(s["_id"]), "plan_ref": s.get("plan_ref"), "title": c.get("title") or s["title"], "category": c.get("category") or s.get("category"),
            "location": c.get("location"), "version": s["version"], "status": "approved", "approved_at": iso(s.get("reviewed_at"))}


async def _access(ctx: Ctx, s: dict) -> str | None:
    """'owner', 'granted' or None. Never trusts client-supplied ownership."""
    if s["agent_id"] == ctx.agent_id:
        return "owner"
    g = await approval_db().plan_access_grants.find_one({"submission_id": s["_id"], "agent_id": ctx.agent_id, "active": True}, {"_id": 1})
    return "granted" if g else None


async def _published(sub_id: str) -> dict:
    s = await approval_db().plan_submissions.find_one({"_id": oid(sub_id, "Plan"), **PUBLISHED})
    if not s:
        raise not_found("Plan")
    return s


@router.get("/plan-catalogue")
async def catalogue(ctx: Ctx = Depends(approved_agent), q: str | None = Query(None, max_length=100), category: str | None = Query(None, max_length=40),
                    page: int = Query(1, ge=1, le=10000), page_size: int = Query(12, ge=1, le=60)):
    match: dict = dict(PUBLISHED)
    if category in C.PLAN_CATEGORIES:
        match["catalogue.category"] = category
    if q:
        rx = contains_regex(q)
        match["$or"] = [{"catalogue.title": rx}, {"plan_ref": rx}, {"catalogue.location": rx}]
    pipeline = [
        {"$match": match},
        {"$sort": {"version": -1}},
        {"$group": {"_id": {"a": "$agent_id", "p": "$plan_id"}, "doc": {"$first": "$$ROOT"}}},  # latest approved version of each plan
        {"$replaceRoot": {"newRoot": "$doc"}},
        {"$sort": {"reviewed_at": -1}},
        {"$facet": {"items": [{"$skip": (page - 1) * page_size}, {"$limit": page_size}], "total": [{"$count": "n"}]}},
    ]
    res = (await (await approval_db().plan_submissions.aggregate(pipeline)).to_list(None))[0]
    subs = res["items"]
    ids = [s["_id"] for s in subs]
    adb = approval_db()
    grants = {g["submission_id"] for g in await adb.plan_access_grants.find({"agent_id": ctx.agent_id, "submission_id": {"$in": ids}, "active": True}).to_list(None)}
    reqs: dict = {}
    for r in await adb.plan_view_requests.find({"requester_id": ctx.agent_id, "submission_id": {"$in": ids}}).sort("created_at", 1).to_list(None):
        reqs[r["submission_id"]] = r  # latest wins
    items = []
    for s in subs:
        item = _meta(s)
        mine = s["agent_id"] == ctx.agent_id
        r = reqs.get(s["_id"])
        item.update(is_mine=mine, can_view=mine or s["_id"] in grants, request_status=None if mine else (r["status"] if r else None),
                    request_remarks=r.get("remarks") if r and not mine else None)
        items.append(item)
    total = res["total"][0]["n"] if res["total"] else 0
    return {"items": items, **paginate_meta(total, page, page_size)}


@router.get("/plan-catalogue/{sub_id}")
async def catalogue_detail(sub_id: str, ctx: Ctx = Depends(approved_agent)):
    s = await _published(sub_id)
    access = await _access(ctx, s)
    if not access:
        raise AppError(403, "PLAN_ACCESS_REQUIRED", "Request access to view this plan")
    out = _meta(s)
    out.update(access=access, description=s.get("description"), filename=s.get("filename"), content_type=s.get("content_type"), size=s.get("size"),
               file_url=f"/api/v1/plan-catalogue/{sid(s['_id'])}/file")
    return {"plan": out}


@router.get("/plan-catalogue/{sub_id}/file")
async def catalogue_file(sub_id: str, download: bool = False, ctx: Ctx = Depends(approved_agent)):
    s = await _published(sub_id)
    if not await _access(ctx, s):
        raise AppError(403, "PLAN_ACCESS_REQUIRED", "Request access to view this plan")
    return await stream_review(s["file_id"], download=download)


@router.post("/plan-catalogue/{sub_id}/request-view", status_code=201)
async def request_view(sub_id: str, data: ViewRequestIn, ctx: Ctx = Depends(approved_agent)):
    s = await _published(sub_id)
    access = await _access(ctx, s)
    if access == "owner":
        raise conflict("This is your own plan", "OWN_PLAN")
    if access == "granted":
        raise conflict("You already have access to this plan", "ALREADY_GRANTED")
    adb = approval_db()
    now = utcnow()
    seq = await auth_db().counters.find_one_and_update({"_id": "view_request_ref"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER)
    doc = {"request_ref": f"VR-{seq['seq']:05d}", "submission_id": s["_id"], "plan_id": s["plan_id"], "plan_ref": s.get("plan_ref"), "version": s["version"],
           "title": (s.get("catalogue") or {}).get("title") or s["title"], "owner_id": s["agent_id"],
           "requester_id": ctx.agent_id, "requester_ref": ctx.user.get("agent_ref"), "requester_name": ctx.user["full_name"],
           "reason": (data.reason or "").strip() or None, "status": "pending", "created_at": now}
    try:
        res = await adb.plan_view_requests.insert_one(doc)  # unique partial index: one pending request per agent and plan version
    except DuplicateKeyError:
        raise conflict("You already have a pending request for this plan", "REQUEST_PENDING")
    await adb.plan_view_history.insert_one({"request_id": res.inserted_id, "action": "requested", "status": "pending", "remarks": doc["reason"],
                                            "by_name": ctx.user["full_name"], "subject": f"{doc['title']} ({doc['plan_ref']} v{doc['version']}) · {doc['requester_ref']}",
                                            "created_at": now})
    await adb.admin_notifications.insert_one({"kind": "plan_view_request", "title": "Plan view request",
                                              "message": f"{ctx.user.get('agent_ref')} requested to view {doc['title']} ({doc['plan_ref']})",
                                              "params": {"ref": ctx.user.get("agent_ref"), "title": doc["title"], "plan_ref": doc["plan_ref"]},
                                              "link": f"/admin/plan-view-requests/{res.inserted_id}", "read": False, "created_at": now})
    return {"ok": True, "request_status": "pending"}


@router.get("/plan-view-requests")
async def my_view_requests(ctx: Ctx = Depends(approved_agent), page: int = Query(1, ge=1, le=10000), page_size: int = Query(15, ge=1, le=100)):
    col = approval_db().plan_view_requests
    f = {"requester_id": ctx.agent_id}
    total = await col.count_documents(f)
    items = await col.find(f).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size).to_list(None)
    return {"items": [{"id": sid(r["_id"]), "request_ref": r.get("request_ref"), "submission_id": sid(r["submission_id"]), "plan_ref": r.get("plan_ref"),
                       "title": r.get("title"), "version": r.get("version"), "status": r["status"], "reason": r.get("reason"), "remarks": r.get("remarks"),
                       "created_at": iso(r["created_at"]), "decided_at": iso(r.get("decided_at"))} for r in items], **paginate_meta(total, page, page_size)}
