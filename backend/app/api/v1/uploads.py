import re
from datetime import timedelta

from bson import Binary
from fastapi import APIRouter, Depends, Query, Request

from app.core.errors import AppError
from app.database.mongo import private_db
from app.utils.common import utcnow
from app.utils.files import CHUNK_BYTES, MAX_CHUNKS

from app.core.errors import not_found
from app.dependencies.auth import Ctx, current_agent
from app.services.file_service import private_file_meta, stream_private
from app.utils.common import oid

router = APIRouter(tags=["files"])


@router.get("/files/{file_id}")
async def get_file(file_id: str, download: bool = False, ctx: Ctx = Depends(current_agent)):
    """Authorized private file retrieval. Files are looked up by id AND the session's agent_id, so
    another agent's (or an administrator's) request can never resolve the file."""
    fid = oid(file_id, "File")
    meta = await private_file_meta(ctx.agent_id, fid)
    if meta["metadata"].get("kind") == "property_voice":  # voice notes were removed; old recordings stay stored but are never served
        raise not_found("File")
    if meta["metadata"].get("kind") != "profile_photo" and ctx.user.get("status") != "approved":
        raise not_found("File")
    return await stream_private(ctx.agent_id, fid, download=download)


@router.post("/uploads/chunks", status_code=201)
async def upload_chunk(request: Request, upload_id: str = Query(..., min_length=16, max_length=64), index: int = Query(..., ge=0, lt=MAX_CHUNKS),
                       total: int = Query(..., ge=1, le=MAX_CHUNKS), ctx: Ctx = Depends(current_agent)):
    """One part of a large file (the hosting platform caps a single request at about 4.5 MB). The parts are joined and
    validated like any other upload when the file is attached; they belong to the signed-in agent and expire after 6 hours."""
    if not re.fullmatch(r"[A-Za-z0-9-]+", upload_id) or index >= total:
        raise AppError(400, "UPLOAD_FAILED", "Invalid upload part")
    data = await request.body()
    if not data or len(data) > CHUNK_BYTES:
        raise AppError(413, "FILE_TOO_LARGE", "Upload part is too large")
    now = utcnow()
    await private_db().upload_chunks.replace_one(
        {"_id": f"{ctx.agent_id}:{upload_id}:{index}"},
        {"agent_id": ctx.agent_id, "upload_id": upload_id, "index": index, "total": total, "data": Binary(data),
         "created_at": now, "expires_at": now + timedelta(hours=6)}, upsert=True)
    return {"ok": True}
