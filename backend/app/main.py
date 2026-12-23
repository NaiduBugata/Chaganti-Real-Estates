"""ASGI entry point (Vercel looks for `app` here; locally: uvicorn app.main:app).

If the deployed environment variables are invalid, the real API (app.api_app) is not started: production security checks stay
in force. A minimal app answers instead, so the deployment reports the problem with JSON 503s (and the reason in
the function logs) rather than crashing every request with a 500.
"""
import logging
import os

from pydantic import ValidationError

try:
    from app.api_app import app
except ValidationError as exc:
    if not os.environ.get("VERCEL"):
        raise
    from app.core.misconfigured import build_app

    logging.basicConfig(level="INFO")
    app = build_app(exc)
