"""Public (signed-out) endpoints for the home page. Never returns any agent or business data."""
from typing import Annotated

from fastapi import APIRouter, Request
from pydantic import StringConstraints

from app.database.mongo import approval_db
from app.schemas.common import Strict
from app.utils import rate_limit
from app.utils.common import utcnow

router = APIRouter(prefix="/public", tags=["public"])


class ContactIn(Strict):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    phone: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9+\- ]{7,16}$")]
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=600)]


@router.post("/contact", status_code=201)
async def contact(data: ContactIn, request: Request):
    """Stores the enquiry for the administrator (rate limited per IP)."""
    await rate_limit.check(f"contact:{rate_limit.client_ip(request)}", 5, 3600)
    now = utcnow()
    adb = approval_db()
    res = await adb.contact_messages.insert_one({"name": data.name, "phone": data.phone, "message": data.message, "created_at": now})
    await adb.admin_notifications.insert_one({"kind": "contact_message", "title": "New website enquiry",
                                              "message": f"{data.name} ({data.phone}): {data.message}",
                                              "params": {"name": data.name, "phone": data.phone, "message": data.message},
                                              "link": None, "read": False, "created_at": now, "ref_id": res.inserted_id})
    return {"ok": True}
