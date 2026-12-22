from urllib.parse import quote

from bson import ObjectId
from fastapi.responses import StreamingResponse
from gridfs.errors import NoFile

from app.core.errors import not_found
from app.database.mongo import private_db, private_files, review_files


async def store_private(agent_id: ObjectId, data: bytes, content_type: str, filename: str, kind: str) -> ObjectId:
    return await private_files().upload_from_stream(filename, data, metadata={"agent_id": agent_id, "kind": kind, "content_type": content_type, "size": len(data)})


async def delete_private(agent_id: ObjectId, file_id) -> None:
    if not file_id:
        return
    meta = await private_db()["private_files.files"].find_one({"_id": file_id, "metadata.agent_id": agent_id}, {"_id": 1})
    if meta:
        try:
            await private_files().delete(file_id)
        except NoFile:
            pass


async def private_file_meta(agent_id: ObjectId, file_id: ObjectId) -> dict:
    meta = await private_db()["private_files.files"].find_one({"_id": file_id, "metadata.agent_id": agent_id})
    if not meta:
        raise not_found("File")
    return meta


def _disposition(filename: str, download: bool) -> str:
    kind = "attachment" if download else "inline"
    ascii_name = filename.encode("ascii", "ignore").decode() or "file"
    return f"{kind}; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(filename)}"


async def _stream(bucket, meta: dict, download: bool) -> StreamingResponse:
    grid_out = await bucket.open_download_stream(meta["_id"])

    async def body():
        while True:
            chunk = await grid_out.readchunk()
            if not chunk:
                break
            yield chunk

    ctype = meta["metadata"]["content_type"]
    headers = {
        "Content-Disposition": _disposition(meta["filename"], download),
        "Content-Length": str(meta["length"]),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
    }
    return StreamingResponse(body(), media_type=ctype, headers=headers)


async def stream_private(agent_id: ObjectId, file_id: ObjectId, download: bool = False) -> StreamingResponse:
    meta = await private_file_meta(agent_id, file_id)
    return await _stream(private_files(), meta, download)


async def stream_review(file_id: ObjectId, download: bool = False) -> StreamingResponse:
    from app.database.mongo import approval_db
    meta = await approval_db()["review_files.files"].find_one({"_id": file_id})
    if not meta:
        raise not_found("File")
    return await _stream(review_files(), meta, download)


async def copy_to_review(agent_id: ObjectId, file_id: ObjectId, extra_meta: dict) -> ObjectId:
    """Create an immutable copy of a submitted document in the approval database."""
    meta = await private_file_meta(agent_id, file_id)
    grid_out = await private_files().open_download_stream(file_id)
    data = await grid_out.read()
    return await review_files().upload_from_stream(meta["filename"], data, metadata={
        "agent_id": agent_id, "content_type": meta["metadata"]["content_type"], "size": len(data), **extra_meta})


async def publish_profile_photo(agent_id: ObjectId, data: bytes | None, content_type: str = "", filename: str = "") -> None:
    """The administrator's registry may show the agent's profile photo. A separate copy is kept in the
    approval database so the admin portal never reads the private file store."""
    from app.database.mongo import approval_db
    adb = approval_db()
    old = await adb["review_files.files"].find({"metadata.agent_id": agent_id, "metadata.kind": "profile_photo"}, {"_id": 1}).to_list(None)
    for f in old:
        try:
            await review_files().delete(f["_id"])
        except NoFile:
            pass
    fid = None
    if data:
        fid = await review_files().upload_from_stream(filename or "photo", data, metadata={"agent_id": agent_id, "kind": "profile_photo",
                                                                                           "content_type": content_type, "size": len(data)})
    await adb.agent_applications.update_one({"agent_id": agent_id}, {"$set": {"photo_file_id": fid}})
