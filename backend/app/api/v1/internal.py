"""Endpoints for the hosting platform only (not for browsers)."""
import logging

from fastapi import APIRouter, Request

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import constant_compare
from app.services import reminders

router = APIRouter(prefix="/internal", tags=["internal"], include_in_schema=False)
log = logging.getLogger("cre.internal")


@router.api_route("/process-reminders", methods=["GET", "POST"])
async def process_reminders(request: Request):
    """Sends every reminder that is due (follow-ups, past-due follow-ups, the three sale reminders) and moves sales whose
    time has passed to Pending. Called by Vercel Cron (GET with "Authorization: Bearer <CRON_SECRET>") or any external
    scheduler with the same header. Safe to call often or concurrently: each reminder is claimed atomically and its
    notification has a unique key, so nothing is sent twice; anything missed while no call came is sent on the next call."""
    secret = get_settings().CRON_SECRET
    given = request.headers.get("authorization", "")
    if len(secret) < 32 or not constant_compare(given, f"Bearer {secret}"):
        raise AppError(404, "NOT_FOUND", "Not found")  # do not reveal the endpoint
    sent = await reminders.run_once()
    log.info("Reminder run: %s delivered", sent)
    return {"ok": True, "delivered": sent}
