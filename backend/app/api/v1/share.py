import asyncio
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.dependencies.auth import Ctx, approved_agent
from app.core.errors import AppError, bad_request, not_found
from app.repositories.owned import AgentRepo
from app.schemas.common import Mobile
from app.services import whatsapp_cloud
from app.services import whatsapp_templates as wa_templates
from app.services.agent_events import log_activity
from app.services.brochure import build_brochure
from app.services.telugu_address import to_telugu_address
from app.database.mongo import private_files
from app.utils.common import oid

router = APIRouter(prefix="/share", tags=["share"])

Text = lambda n: Annotated[str, StringConstraints(max_length=n, strip_whitespace=True)]  # noqa: E731


class Row(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: Text(120)
    value: Text(4000)


class BrochureIn(BaseModel):
    """Labels are already in the agent's selected language; values are user-entered and printed unchanged.
    The agent's own name and mobile come from the session, never from the request."""
    model_config = ConfigDict(extra="forbid")
    heading: Text(120)
    subheading: Text(200)
    rows: list[Row] = Field(default_factory=list, max_length=40)
    note: Text(600) | None = None
    include_agent: bool = False
    agent_label: Text(80) = "Contact Agent"
    mobile_label: Text(80) = "Mobile"
    footer_text: Text(200) = "Chaganti Real Estate"
    page_label: Text(80) = "Page {page} of {pages}"
    filename: Text(120) = "brochure"


def _phone(m: str) -> str:
    return f"+91 {m[:5]} {m[5:]}" if re.fullmatch(r"\d{10}", m or "") else (m or "")


@router.post("/brochure")
async def brochure(data: BrochureIn, ctx: Ctx = Depends(approved_agent)):
    contact = None
    if data.include_agent:
        contact = (f"{data.agent_label}: {ctx.user['full_name']}", f"{data.mobile_label}: {_phone(ctx.user['mobile'])}")
    pdf = build_brochure(heading=data.heading, subheading=data.subheading, rows=[(r.label, r.value) for r in data.rows if r.value],
                         footer_text=data.footer_text, page_label=data.page_label, note=data.note, contact=contact)
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", data.filename).strip("-")[:80] or "brochure"
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{safe}.pdf"', "Cache-Control": "no-store"})


@router.get("/whatsapp/status")
async def whatsapp_status(ctx: Ctx = Depends(approved_agent)):
    """Whether WhatsApp Business is set up, and the ad templates with their Meta approval status (no credentials)."""
    on = whatsapp_cloud.enabled()
    statuses = await whatsapp_cloud.template_statuses() if on else {}
    templates = [{**d, "status": statuses.get(f"{d['name']}:{wa_templates.LANGS[d['lang']]}", "UNKNOWN" if not statuses else "MISSING")}
                 for d in wa_templates.definitions()]
    return {"enabled": on, "caption_max": whatsapp_cloud.CAPTION_MAX, "param_max": whatsapp_cloud.PARAM_MAX,
            "templates_checked": bool(statuses), "templates": templates if on else []}


Id24 = Annotated[str, StringConstraints(min_length=24, max_length=24)]


class WhatsAppSendIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    property_id: Id24
    media_ids: list[Id24] = Field(min_length=1, max_length=4)  # cover first; 2-4 photos become one collage
    to: Mobile
    mode: Literal["template", "caption"] = "template"
    consent: bool = False  # the agent confirms the recipient agreed to get WhatsApp messages from the business
    lang: Literal["en", "te"] = "en"
    values: list[Annotated[str, StringConstraints(max_length=1000)]] = Field(default_factory=list, max_length=20)
    caption: Annotated[str, StringConstraints(max_length=whatsapp_cloud.CAPTION_MAX)] | None = None


def _clean_value(v: str) -> str:
    """WhatsApp template values: no line breaks or tabs, never 4+ spaces in a row, never empty."""
    v = re.sub(r"\s*[\r\n\t]+\s*", " · ", v or "")
    v = re.sub(r" {2,}", " ", v).strip(" ·")
    return (v or "—")[: whatsapp_cloud.PARAM_MAX]


async def _prepared_image(repo: AgentRepo, ctx: Ctx, property_id: str, media_ids: list[str]) -> tuple[dict, bytes]:
    """The agent's own property and ONE JPEG: the selected photo, or a collage of 2-4 selected photos (cover first)."""
    p = await repo.properties.get(property_id, "Property")
    blobs = []
    for mid in dict.fromkeys(media_ids):
        m = await repo.property_media.find_one({"_id": oid(mid, "Photo"), "property_id": p["_id"], "kind": {"$in": ["photo", "location_photo"]}})
        if not m:
            raise not_found("Photo")
        stream = await private_files().open_download_stream(m["file_id"])
        if (stream.metadata or {}).get("agent_id") != ctx.agent_id:
            raise not_found("Photo")
        blobs.append(await stream.read())
    try:
        return p, await asyncio.to_thread(whatsapp_cloud.prepare_image, blobs)
    except AppError:
        raise
    except Exception:  # noqa: BLE001
        raise bad_request("This photo could not be prepared for WhatsApp", "WHATSAPP_IMAGE_TYPE")


class WhatsAppImageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    property_id: Id24
    media_ids: list[Id24] = Field(min_length=1, max_length=4)


@router.post("/whatsapp/image")
async def whatsapp_image(data: WhatsAppImageIn, ctx: Ctx = Depends(approved_agent)):
    """The single picture for a manual WhatsApp share (photo or collage). The ad text stays text: it is pasted as the caption."""
    _, jpeg = await _prepared_image(AgentRepo(ctx.agent_id), ctx, data.property_id, data.media_ids)
    return Response(jpeg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.post("/whatsapp/send")
async def whatsapp_send(data: WhatsAppSendIn, ctx: Ctx = Depends(approved_agent)):
    """ONE WhatsApp message with the photo (or a collage of the selected photos) on top and the ad below it,
    either as an approved template (any time, opted-in recipient) or as an image caption (24-hour window)."""
    if not whatsapp_cloud.enabled():
        raise AppError(400, "WHATSAPP_NOT_CONFIGURED", "WhatsApp Business is not set up on this server")
    if not data.consent:
        raise bad_request("Confirm that this person agreed to receive WhatsApp messages from your business", "WHATSAPP_CONSENT_REQUIRED")
    repo = AgentRepo(ctx.agent_id)
    p, jpeg = await _prepared_image(repo, ctx, data.property_id, data.media_ids)

    if data.mode == "template":
        cat = p["category"]
        keys = wa_templates.params(cat)
        if len(data.values) != len(keys):
            raise bad_request("The ad values do not match the WhatsApp template", "WHATSAPP_TEMPLATE_VALUES")
        values = [_clean_value(v) for v in data.values]
        if len(wa_templates.render(cat, data.lang, values)) > whatsapp_cloud.BODY_MAX:
            raise bad_request("The ad is too long for a WhatsApp template (1024 characters). Shorten some values.", "WHATSAPP_TEMPLATE_TOO_LONG")
        media_id = await whatsapp_cloud.upload_media(jpeg)
        msg_id = await whatsapp_cloud.send_template(data.to, media_id, wa_templates.template_name(cat, data.lang), wa_templates.LANGS[data.lang], values)
    else:
        if not (data.caption or "").strip():
            raise bad_request("The ad text is empty", "WHATSAPP_CAPTION_REQUIRED")
        media_id = await whatsapp_cloud.upload_media(jpeg)
        msg_id = await whatsapp_cloud.send_caption(data.to, media_id, data.caption)
    await log_activity(repo, "shared", "property", p["_id"], f"Sent WhatsApp ad for {p.get('title') or p.get('property_ref')}", {"name": p.get("property_ref")})
    # Accepted by WhatsApp; delivery and read receipts only arrive through a webhook, which this local server does not have.
    return {"ok": True, "accepted": True, "message_id": msg_id}


class TeluguTextIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    texts: list[Annotated[str, StringConstraints(max_length=500)]] = Field(max_length=40)


@router.post("/telugu-text")
async def telugu_text(data: TeluguTextIn, ctx: Ctx = Depends(approved_agent)):
    """Telugu versions of address / location text for sharing in Telugu. Stateless: nothing is saved."""
    return {"items": [{"source": t, **to_telugu_address(t)} for t in data.texts]}
