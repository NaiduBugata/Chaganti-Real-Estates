"""Stand-in app used on Vercel only when the Environment Variables fail validation (see app/main.py)."""
import logging

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.models.constants import meta

logger = logging.getLogger("cre")

_BODY = {"error": {"code": "SERVICE_MISCONFIGURED", "message": "The service is temporarily unavailable. Please try again shortly."}}
_HEADERS = {"Cache-Control": "no-store"}


def build_app(exc: ValidationError) -> FastAPI:
    # Log only the rule that failed, never the submitted values (they can contain connection strings).
    for err in exc.errors(include_input=False, include_url=False):
        field = ".".join(str(p) for p in err.get("loc", ())) or "settings"
        logger.error("Configuration rejected (%s): %s", field, err.get("msg", "invalid value"))

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/api/v1/health")
    async def health():
        return JSONResponse({"status": "misconfigured", "database": "unavailable", "environment": "unconfigured"},
                            status_code=503, headers=_HEADERS)

    @app.get("/api/v1/meta")
    async def get_meta():  # static reference data; needs no database or secrets
        return JSONResponse(meta(), headers=_HEADERS)

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    async def unavailable(path: str):
        return JSONResponse(_BODY, status_code=503, headers=_HEADERS)

    return app
