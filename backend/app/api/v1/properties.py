from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile

from app.core.config import get_settings
from app.core.errors import AppError, bad_request, not_found
from app.dependencies.auth import Ctx, approved_agent
from app.models import constants as C
from app.repositories.owned import AgentRepo
from app.schemas.common import Strict
from app.schemas.records import PropertyIn
from app.services.agent_events import log_activity
from app.services.file_service import delete_private, store_private, stream_private
from app.services.property_service import build_property_doc, delete_property_cascade, insert_property, media_out, parse_facings, property_filters, refresh_primary
from app.services.serializers import property_brief, property_out
from app.utils.common import contains_regex, oid, paginate_meta
from app.utils.files import DOC_TYPES, IMAGE_TYPES, read_validated

router = APIRouter(prefix="/properties", tags=["properties"])


class MediaPatchIn(Strict):
    is_primary: bool


@router.get("")
async def list_properties(
    ctx: Ctx = Depends(approved_agent),
    q: str | None = Query(None, max_length=100), category: str | None = Query(None, max_length=40),
    district: str | None = Query(None, max_length=80), property_status: str | None = Query(None, max_length=30),
    draft: bool | None = None, seller_id: str | None = Query(None, max_length=24), facing: str | None = Query(None, max_length=200),
    max_road_distance: float | None = Query(None, ge=0), road_distance_unit: str | None = Query(None, max_length=4), road_access: str | None = Query(None, max_length=10),
    page: int = Query(1, ge=1, le=10000), page_size: int = Query(20, ge=1, le=100), sort: str = Query("newest", max_length=12),
):
    repo = AgentRepo(ctx.agent_id)
    f = property_filters({"category": category if category in C.PROPERTY_CATEGORIES else None, "district": district,
                          "property_status": property_status if property_status in C.PROPERTY_STATUSES else None, "draft": draft,
                          "facing": parse_facings(facing), "max_road_distance": max_road_distance,
                          "road_distance_unit": road_distance_unit if road_distance_unit in C.DISTANCE_UNITS else None,
                          "road_access": road_access if road_access in C.ROAD_ACCESS else None})
    if seller_id:
        f["seller_id"] = oid(seller_id, "Seller")
    if f.get("status") and draft is None:  # a status filter lists completed properties; drafts have their own filter
        f["is_draft"] = {"$ne": True}
    if q:
        rx = contains_regex(q)
        f.setdefault("$and", []).append({"$or": [{"title": rx}, {"property_ref": rx}, {"village": rx}, {"mandal": rx}, {"district": rx},
                    {"details.venture_name": rx}, {"details.apartment_name": rx}, {"details.building_name": rx}, {"details.house_name": rx}]})
    total = await repo.properties.count(f)
    order = {"oldest": [("created_at", 1)], "price_high": [("total_price_paise", -1), ("created_at", -1)],
             "price_low": [("total_price_paise", 1), ("created_at", -1)]}.get(sort, [("created_at", -1)])
    items = await repo.properties.find(f, sort=order, skip=(page - 1) * page_size, limit=page_size)
    return {"items": [property_brief(p) for p in items], **paginate_meta(total, page, page_size)}


@router.get("/status-counts")
async def status_counts(ctx: Ctx = Depends(approved_agent), category: str | None = Query(None, max_length=40)):
    """Database counts for the Properties status summary, optionally for one category."""
    repo = AgentRepo(ctx.agent_id)
    match = {"category": category} if category in C.PROPERTY_CATEGORIES else {}
    rows = await repo.properties.aggregate([
        {"$match": match},
        {"$group": {"_id": {"$cond": [{"$eq": ["$is_draft", True]}, "__draft", {"$ifNull": ["$status", "available"]}]}, "n": {"$sum": 1}}},
    ])
    by = {r["_id"]: r["n"] for r in rows}
    counts = {k: by.get(k, 0) for k in C.PROPERTY_STATUSES}
    counts["draft"] = by.get("__draft", 0)
    counts["all"] = sum(by.values())
    return {"counts": counts, "category": match.get("category")}


@router.post("", status_code=201)
async def create_property(data: PropertyIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    doc = await build_property_doc(repo, data)
    if doc.get("status") in C.DEAL_MANAGED_STATUSES:  # these come only from a deal
        doc["status"] = "available"
    p = await insert_property(repo, doc, data.category)
    return {"property": property_out(p)}


@router.get("/{property_id}")
async def get_property(property_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    seller = await repo.sellers.find_one({"_id": p["seller_id"]})
    media = await repo.property_media.find({"property_id": p["_id"], "kind": {"$ne": "voice"}}, sort=[("kind", 1), ("is_primary", -1), ("sort", 1)], limit=500)
    return {"property": property_out(p, seller), "media": [media_out(m) for m in media]}


@router.patch("/{property_id}")
async def update_property(property_id: str, data: PropertyIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    doc = await build_property_doc(repo, data)
    doc["title"] = doc["title"] or p["property_ref"]  # the property ID itself never changes
    if p.get("deal_id") or doc.get("status") in C.DEAL_MANAGED_STATUSES:
        doc["status"] = p.get("status") or "available"  # a deal owns the sale status (Sell / Deals & Reminders)
    p = await repo.properties.update(p["_id"], doc)
    await log_activity(repo, "updated", "property", p["_id"], f"Updated property {p['title']}", {"name": p["title"]})
    return {"property": property_out(p)}


@router.delete("/{property_id}")
async def delete_property(property_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    if await repo.deals.count({"property_id": p["_id"], "status": {"$in": list(C.DEAL_OPEN_STATUSES)}}):
        raise AppError(409, "PROPERTY_HAS_DEAL", "Cancel or complete the open deal before deleting this property")
    await delete_property_cascade(repo, p["_id"])
    await log_activity(repo, "deleted", "property", None, f"Deleted property {p['title']}", {"name": p["title"]})
    return {"ok": True}


@router.get("/{property_id}/media")
async def list_media(property_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    media = await repo.property_media.find({"property_id": p["_id"], "kind": {"$ne": "voice"}}, sort=[("kind", 1), ("is_primary", -1), ("sort", 1)], limit=500)
    return {"items": [media_out(m) for m in media]}


@router.post("/{property_id}/media", status_code=201)
async def upload_media(property_id: str, files: list[UploadFile] = File(...),
                       kind: Literal["photo", "document", "location_photo"] = Form("photo"), ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    settings = get_settings()
    limit = {"photo": settings.MAX_PROPERTY_IMAGES, "document": settings.MAX_PROPERTY_IMAGES, "location_photo": 1}[kind]
    if kind == "location_photo":  # a single location photograph; a new upload replaces the old one
        for old in await repo.property_media.find({"property_id": p["_id"], "kind": kind}, limit=10):
            await repo.property_media.delete(old["_id"])
            await delete_private(ctx.agent_id, old["file_id"])
    existing = await repo.property_media.count({"property_id": p["_id"], "kind": kind})
    if len(files) > 10:
        raise bad_request("Upload at most 10 files at a time", "TOO_MANY_FILES", params={"limit": 10})
    if existing + len(files) > limit:
        raise bad_request(f"A property can have at most {limit} {kind}s", "LIMIT_REACHED", params={"limit": limit, "kind": kind})
    created = []
    for i, upload in enumerate(files):
        allowed = {"photo": IMAGE_TYPES, "location_photo": IMAGE_TYPES, "document": DOC_TYPES | IMAGE_TYPES}[kind]
        data, ctype, name = await read_validated(upload, allowed)
        fid = await store_private(ctx.agent_id, data, ctype, name, f"property_{kind}")
        try:
            m = await repo.property_media.insert({"property_id": p["_id"], "file_id": fid, "kind": kind, "filename": name,
                                                  "content_type": ctype, "size": len(data), "is_primary": False, "sort": existing + i})
        except Exception:
            await delete_private(ctx.agent_id, fid)  # no orphan file on failure
            raise
        created.append(m)
    await refresh_primary(repo, p["_id"])
    await log_activity(repo, "uploaded", "property", p["_id"], f"Uploaded {len(created)} {kind}(s) to {p['title']}", {"name": p["title"], "count": len(created), "kind": kind})
    fresh = await repo.property_media.find({"_id": {"$in": [m["_id"] for m in created]}})
    return {"items": [media_out(m) for m in fresh]}


@router.patch("/{property_id}/media/{media_id}")
async def update_media(property_id: str, media_id: str, data: MediaPatchIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    m = await repo.property_media.get(media_id, "Media")
    if m["property_id"] != p["_id"] or m["kind"] != "photo":
        raise bad_request("Only photographs can be set as the primary image", "PRIMARY_PHOTO_ONLY")
    if data.is_primary:
        await repo.property_media.update_many({"property_id": p["_id"]}, {"$set": {"is_primary": False}})
        await repo.property_media.update(m["_id"], {"is_primary": True})
    await refresh_primary(repo, p["_id"])
    return {"ok": True}


@router.delete("/{property_id}/media/{media_id}")
async def delete_media(property_id: str, media_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    m = await repo.property_media.get(media_id, "Media")
    if m["property_id"] != p["_id"]:
        raise bad_request("Media does not belong to this property", "NOT_FOUND")
    await repo.property_media.delete(m["_id"])
    await delete_private(ctx.agent_id, m["file_id"])
    await refresh_primary(repo, p["_id"])
    return {"ok": True}


_ = oid


@router.get("/{property_id}/media/{media_id}/file")
async def property_photo(property_id: str, media_id: str, ctx: Ctx = Depends(approved_agent)):
    """Photo for an advertisement. The media record must belong to BOTH the signed-in agent and this
    property, and only photographs are served (never documents or voice notes)."""
    repo = AgentRepo(ctx.agent_id)
    p = await repo.properties.get(property_id, "Property")
    m = await repo.property_media.find_one({"_id": oid(media_id, "Photo"), "property_id": p["_id"], "kind": {"$in": ["photo", "location_photo"]}})
    if not m:
        raise not_found("Photo")
    return await stream_private(ctx.agent_id, m["file_id"])
