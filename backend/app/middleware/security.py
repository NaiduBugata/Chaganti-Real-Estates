from urllib.parse import urlparse

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import get_settings

UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


def _origin_of(url: str) -> str:
    p = urlparse(url)
    return f"{p.scheme}://{p.netloc}" if p.scheme and p.netloc else ""


class SecurityMiddleware(BaseHTTPMiddleware):
    """Origin verification for state-changing requests plus defensive response headers."""

    async def dispatch(self, request: Request, call_next):
        s = get_settings()
        if request.method in UNSAFE:
            origin = request.headers.get("origin") or _origin_of(request.headers.get("referer", ""))
            if origin:
                allowed = set(s.cors_origins)
                allowed.add(f"{request.url.scheme}://{request.url.netloc}")
                if origin.rstrip("/") not in allowed:
                    return JSONResponse(status_code=403, content={"error": {"code": "ORIGIN_REJECTED", "message": "Request origin not allowed"}})
        response = await call_next(request)
        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        h.setdefault("Cross-Origin-Resource-Policy", "same-origin")
        if request.url.path.startswith("/api/") and "/files/" not in request.url.path and not request.url.path.endswith(("/download", "/file", "/brochure")):
            h.setdefault("Cache-Control", "no-store")
            h.setdefault("X-Frame-Options", "DENY")
        else:
            h.setdefault("X-Frame-Options", "SAMEORIGIN")
        if s.is_production:
            h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response
