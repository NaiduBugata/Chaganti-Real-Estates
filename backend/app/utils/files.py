import contextvars
import json
import re
import unicodedata

from fastapi import UploadFile

from app.core.config import get_settings
from app.core.errors import AppError, bad_request

# Large files are sent in parts (see /uploads/chunks); the form then carries a small placeholder of this type.
STAGED_TYPE = "application/x-cre-staged"
CHUNK_BYTES = 4 * 1024 * 1024
MAX_CHUNKS = 32
# The signed-in agent of the current request (set by the auth dependency), so staged parts are only ever read by their owner.
current_owner: contextvars.ContextVar = contextvars.ContextVar("current_owner", default=None)

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
DOC_TYPES = {"application/pdf"}
AUDIO_TYPES = {"audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"}
EXT = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf",
       "audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "audio/mpeg": ".mp3", "audio/wav": ".wav"}


def sniff(head: bytes) -> str | None:
    """Detect the real file type from its signature; never trust the client content type."""
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head.startswith(b"%PDF-"):
        return "application/pdf"
    # Audio (voice notes): browser MediaRecorder produces WebM/Opus (Chrome, Edge, Firefox) or MP4/AAC (Safari)
    if head.startswith(b"\x1aE\xdf\xa3"):
        return "audio/webm"
    if head.startswith(b"OggS"):
        return "audio/ogg"
    if len(head) >= 12 and head[4:8] == b"ftyp":
        return "audio/mp4"
    if head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0):
        return "audio/mpeg"
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio/wav"
    return None


def safe_filename(name: str | None, content_type: str) -> str:
    name = unicodedata.normalize("NFKC", name or "file")
    name = name.replace("\\", "/").split("/")[-1]
    stem = re.sub(r"\.[A-Za-z0-9]{1,5}$", "", name)
    stem = re.sub(r"[^A-Za-z0-9 _.-]", "_", stem).strip(" ._") or "file"
    return stem[:80] + EXT.get(content_type, "")


async def _staged(upload: UploadFile) -> bytes:
    from app.database.mongo import private_db
    owner = current_owner.get()
    try:
        ref = json.loads((await upload.read(512)).decode())
        upload_id, total = str(ref["upload_id"]), int(ref["total"])
    except (ValueError, KeyError, TypeError, UnicodeDecodeError):
        raise bad_request("File is empty or corrupt", "UNSUPPORTED_FILE")
    if owner is None or not (1 <= total <= MAX_CHUNKS) or not re.fullmatch(r"[A-Za-z0-9-]{16,64}", upload_id):
        raise bad_request("File is empty or corrupt", "UNSUPPORTED_FILE")
    col = private_db().upload_chunks
    parts = await col.find({"agent_id": owner, "upload_id": upload_id}).sort("index", 1).to_list(MAX_CHUNKS + 1)
    if [p["index"] for p in parts] != list(range(total)):
        raise AppError(400, "UPLOAD_INCOMPLETE", "Part of the file did not arrive. Please upload it again.")
    data = b"".join(bytes(p["data"]) for p in parts)
    await col.delete_many({"agent_id": owner, "upload_id": upload_id})
    return data


async def read_validated(upload: UploadFile, allowed: set[str]) -> tuple[bytes, str, str]:
    """Read an upload with a hard size cap and signature validation. Returns (data, content_type, filename).
    A large file sent in parts arrives as a placeholder and is assembled from the agent's own parts first."""
    s = get_settings()
    if upload.content_type == STAGED_TYPE:
        data = await _staged(upload)
        head = data[:16]
        ctype = sniff(head)
        if ctype not in allowed:
            kinds = ", ".join(sorted(EXT[t].lstrip(".").upper() for t in allowed))
            raise bad_request(f"Unsupported file type. Allowed: {kinds}", "UNSUPPORTED_FILE", params={"allowed": kinds})
        limit_mb = s.MAX_IMAGE_SIZE_MB if ctype in IMAGE_TYPES else s.MAX_DOCUMENT_SIZE_MB
        if len(data) > limit_mb * 1024 * 1024:
            raise AppError(413, "FILE_TOO_LARGE", f"File exceeds the {limit_mb} MB limit", params={"limit": limit_mb})
        if len(data) < 32:
            raise bad_request("File is empty or corrupt", "UNSUPPORTED_FILE")
        return data, ctype, safe_filename(upload.filename, ctype)
    s = get_settings()
    head = await upload.read(16)
    ctype = sniff(head)
    if ctype not in allowed:
        kinds = ", ".join(sorted(EXT[t].lstrip(".").upper() for t in allowed))
        raise bad_request(f"Unsupported file type. Allowed: {kinds}", "UNSUPPORTED_FILE", params={"allowed": kinds})
    limit_mb = s.MAX_IMAGE_SIZE_MB if ctype in IMAGE_TYPES else s.MAX_DOCUMENT_SIZE_MB
    limit = limit_mb * 1024 * 1024
    chunks = [head]
    size = len(head)
    while True:
        chunk = await upload.read(1024 * 1024)
        if not chunk:
            break
        size += len(chunk)
        if size > limit:
            raise AppError(413, "FILE_TOO_LARGE", f"File exceeds the {limit_mb} MB limit", params={"limit": limit_mb})
        chunks.append(chunk)
    if size < 32:
        raise bad_request("File is empty or corrupt", "UNSUPPORTED_FILE")
    return b"".join(chunks), ctype, safe_filename(upload.filename, ctype)
