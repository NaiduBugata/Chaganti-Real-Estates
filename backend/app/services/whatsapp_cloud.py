"""Official WhatsApp Business Cloud API client (Meta Graph API), standard library only.

Two ways to put the photo and the ad in ONE message bubble:
- template: an approved template with an IMAGE header and the ad as body parameters. Works at any time for a
  recipient who has agreed to receive WhatsApp messages from the business (business-initiated).
- caption: one image message with the whole ad text as its caption. Only delivered inside the 24-hour customer
  service window (the recipient messaged the business number in the last 24 hours).
Credentials come only from backend settings (.env) and are never returned to the browser.
"""
import asyncio
import io
import json
import time
import uuid
from urllib import error, parse, request

from app.core.config import get_settings
from app.core.errors import AppError

CAPTION_MAX = 1024
BODY_MAX = 1024
PARAM_MAX = 300
IMAGE_MAX = 5 * 1024 * 1024
GRAPH = "https://graph.facebook.com"

# Meta error codes worth explaining in plain words
_HINTS = {
    131047: "More than 24 hours have passed since this person last messaged your business number. Use the approved template instead.",
    131026: "This number cannot receive the message (it may not be on WhatsApp).",
    132001: "The template does not exist in this language or is not approved yet.",
    132000: "The number of template values does not match the approved template.",
    132018: "A template value contains a line break, tab or too many spaces.",
    131056: "Too many messages to this number in a short time. Try again later.",
    190: "The WhatsApp access token is invalid or expired.",
    100: "WhatsApp rejected a field in the request.",
}


def _token() -> str:
    s = get_settings()
    return s.WHATSAPP_ACCESS_TOKEN or s.WHATSAPP_CLOUD_TOKEN


def enabled() -> bool:
    return bool(_token() and get_settings().WHATSAPP_PHONE_NUMBER_ID)


def _url(path: str) -> str:
    return f"{GRAPH}/{get_settings().WHATSAPP_API_VERSION}/{path}"


def _http(method: str, url: str, body: bytes | None = None, content_type: str | None = None, headers: dict | None = None) -> dict:
    h = {"Authorization": f"Bearer {_token()}", **(headers or {})}
    if content_type:
        h["Content-Type"] = content_type
    req = request.Request(url, data=body, method=method, headers=h)
    try:
        with request.urlopen(req, timeout=40) as r:
            return json.loads(r.read() or b"{}")
    except error.HTTPError as e:
        try:
            err = json.loads(e.read()).get("error", {})
        except Exception:  # noqa: BLE001
            err = {}
        code = err.get("code")
        detail = (err.get("error_data") or {}).get("details") or err.get("message") or str(e)
        hint = _HINTS.get(code, "")
        raise AppError(502, "WHATSAPP_SEND_FAILED", f"WhatsApp rejected the request: {hint or detail}",
                       params={"reason": f"{hint} ({code}: {detail})"[:400] if hint else f"{code}: {detail}"[:400]})
    except (error.URLError, TimeoutError) as e:
        raise AppError(502, "WHATSAPP_UNREACHABLE", "Could not reach WhatsApp. Check the internet connection.", params={"reason": str(e)[:200]})


def _multipart(data: bytes, content_type: str, filename: str) -> tuple[bytes, str]:
    b = uuid.uuid4().hex
    parts = [
        f'--{b}\r\nContent-Disposition: form-data; name="messaging_product"\r\n\r\nwhatsapp\r\n'.encode(),
        f'--{b}\r\nContent-Disposition: form-data; name="type"\r\n\r\n{content_type}\r\n'.encode(),
        f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\nContent-Type: {content_type}\r\n\r\n'.encode(), data, b"\r\n",
        f"--{b}--\r\n".encode(),
    ]
    return b"".join(parts), f"multipart/form-data; boundary={b}"


def prepare_image(blobs: list[bytes]) -> bytes:
    """One JPEG under 5 MB: the photo itself, or a collage when several photos are selected (cover first)."""
    from PIL import Image, ImageOps

    imgs = []
    for b in blobs[:4]:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(b)))
        imgs.append(im.convert("RGB"))
    if len(imgs) == 1:
        out = imgs[0]
        out.thumbnail((2000, 2000))
    else:
        W = 1600
        if len(imgs) == 2:
            cells, H = [(0, 0, W // 2, 1000), (W // 2, 0, W // 2, 1000)], 1000
        elif len(imgs) == 3:  # cover large on the left, two stacked on the right
            cells, H = [(0, 0, W * 2 // 3, 1200), (W * 2 // 3, 0, W // 3, 600), (W * 2 // 3, 600, W // 3, 600)], 1200
        else:
            cells, H = [(0, 0, W // 2, 600), (W // 2, 0, W // 2, 600), (0, 600, W // 2, 600), (W // 2, 600, W // 2, 600)], 1200
        out = Image.new("RGB", (W, H), "white")
        gap = 6
        for im, (x, y, w, h) in zip(imgs, cells):
            out.paste(ImageOps.fit(im, (w - gap, h - gap), Image.LANCZOS), (x + gap // 2, y + gap // 2))
    for q in (88, 80, 70, 60):
        buf = io.BytesIO()
        out.save(buf, "JPEG", quality=q, optimize=True)
        if buf.tell() <= IMAGE_MAX:
            return buf.getvalue()
        out.thumbnail((out.width * 3 // 4, out.height * 3 // 4))
    raise AppError(400, "WHATSAPP_IMAGE_SIZE", "The photo is too large for WhatsApp")


async def upload_media(jpeg: bytes) -> str:
    body, ctype = _multipart(jpeg, "image/jpeg", "property.jpg")
    res = await asyncio.to_thread(_http, "POST", _url(f"{get_settings().WHATSAPP_PHONE_NUMBER_ID}/media"), body, ctype)
    return res["id"]


async def _send(msg: dict) -> str:
    res = await asyncio.to_thread(_http, "POST", _url(f"{get_settings().WHATSAPP_PHONE_NUMBER_ID}/messages"), json.dumps(msg).encode(), "application/json")
    return (res.get("messages") or [{}])[0].get("id", "")


async def send_caption(to: str, media_id: str, caption: str) -> str:
    return await _send({"messaging_product": "whatsapp", "recipient_type": "individual", "to": f"91{to}", "type": "image",
                        "image": {"id": media_id, "caption": caption}})


async def send_template(to: str, media_id: str, name: str, lang_code: str, values: list[str]) -> str:
    return await _send({"messaging_product": "whatsapp", "recipient_type": "individual", "to": f"91{to}", "type": "template",
                        "template": {"name": name, "language": {"code": lang_code}, "components": [
                            {"type": "header", "parameters": [{"type": "image", "image": {"id": media_id}}]},
                            {"type": "body", "parameters": [{"type": "text", "text": v} for v in values]},
                        ]}})


_status_cache: dict = {"at": 0.0, "data": None}


async def template_statuses() -> dict[str, str]:
    """{"<name>:<lang>": "APPROVED" | "PENDING" | "REJECTED" | ...} from Meta, cached for 5 minutes. Empty when unknown."""
    waba = get_settings().WHATSAPP_BUSINESS_ACCOUNT_ID
    if not (enabled() and waba):
        return {}
    if _status_cache["data"] is not None and time.time() - _status_cache["at"] < 300:
        return _status_cache["data"]
    prefix = get_settings().WHATSAPP_TEMPLATE_PREFIX
    q = parse.urlencode({"fields": "name,language,status", "limit": 100, "name": prefix})
    try:
        res = await asyncio.to_thread(_http, "GET", _url(f"{waba}/message_templates?{q}"))
    except AppError:
        return {}
    data = {f"{t['name']}:{t['language']}": t.get("status", "") for t in res.get("data", []) if t.get("name", "").startswith(prefix)}
    _status_cache.update(at=time.time(), data=data)
    return data
