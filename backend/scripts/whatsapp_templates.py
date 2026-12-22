"""Submit the ten property-ad templates (5 property types x English/Telugu) to Meta for approval, or show their status.

    python -m scripts.whatsapp_templates status
    python -m scripts.whatsapp_templates create

Needs in backend/.env: WHATSAPP_ACCESS_TOKEN, WHATSAPP_BUSINESS_ACCOUNT_ID and, for "create", WHATSAPP_APP_ID
(Meta needs a sample header image, uploaded with the Resumable Upload API of that app). Templates that already
exist are skipped. Meta reviews each template; only APPROVED templates can be sent.
"""
import io
import json
import sys
from urllib import parse, request

from app.core.config import get_settings
from app.core.errors import AppError
from app.services import whatsapp_cloud as wc
from app.services import whatsapp_templates as wt


def _sample_image() -> bytes:
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (1200, 800), (14, 116, 104))
    d = ImageDraw.Draw(im)
    d.rectangle((60, 60, 1140, 740), outline=(255, 255, 255), width=6)
    d.text((480, 380), "Property photo", fill=(255, 255, 255))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=85)
    return buf.getvalue()


def _header_handle() -> str:
    s = get_settings()
    if not s.WHATSAPP_APP_ID:
        sys.exit("Set WHATSAPP_APP_ID in backend/.env (Meta app ID) to upload the sample header image.")
    img = _sample_image()
    q = parse.urlencode({"file_name": "property.jpg", "file_length": len(img), "file_type": "image/jpeg"})
    sess = wc._http("POST", wc._url(f"{s.WHATSAPP_APP_ID}/uploads?{q}"))["id"]
    req = request.Request(wc._url(sess), data=img, method="POST",
                          headers={"Authorization": f"OAuth {wc._token()}", "file_offset": "0", "Content-Type": "application/octet-stream"})
    with request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())["h"]


def _existing() -> dict[str, str]:
    wc._status_cache["data"] = None
    import asyncio
    return asyncio.run(wc.template_statuses())


def main() -> None:
    s = get_settings()
    if not (wc._token() and s.WHATSAPP_BUSINESS_ACCOUNT_ID):
        sys.exit("Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID in backend/.env first.")
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    have = _existing()
    if cmd == "create":
        handle = None
        for d in wt.definitions():
            key = f"{d['name']}:{wt.LANGS[d['lang']]}"
            if key in have:
                print(f"skip   {key} ({have[key]})")
                continue
            handle = handle or _header_handle()
            body = json.dumps(wt.create_payload(d["category"], d["lang"], handle)).encode()
            try:
                res = wc._http("POST", wc._url(f"{s.WHATSAPP_BUSINESS_ACCOUNT_ID}/message_templates"), body, "application/json")
                print(f"sent   {key} -> {res.get('status', '?')}")
            except AppError as e:
                print(f"failed {key}: {e.params.get('reason') if hasattr(e, 'params') else e}")
        have = _existing()
    for d in wt.definitions():
        key = f"{d['name']}:{wt.LANGS[d['lang']]}"
        print(f"{have.get(key, 'MISSING'):10} {key}")


if __name__ == "__main__":
    main()
