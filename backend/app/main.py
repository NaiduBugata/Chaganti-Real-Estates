"""ASGI entry point (Vercel looks for `app = FastAPI(...)` here; locally: uvicorn app.main:app).

The real API lives in app.api_app. If the deployed environment variables are invalid it is not started: production
security checks stay in force, and a minimal stand-in answers with JSON 503s (the reason is in the function logs)
instead of every request crashing with a 500.
"""
import logging
import os

from fastapi import FastAPI
from pydantic import ValidationError

try:
    from app.api_app import app as _inner
except ValidationError as exc:
    if not os.environ.get("VERCEL"):
        raise
    from app.core.misconfigured import build_app

    logging.basicConfig(level="INFO")
    _inner = build_app(exc)

app = FastAPI(lifespan=_inner.router.lifespan_context, docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/", _inner)
