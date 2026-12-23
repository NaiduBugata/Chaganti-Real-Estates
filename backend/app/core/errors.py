from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
import logging

from pymongo.errors import ConfigurationError, ConnectionFailure, OperationFailure, PyMongoError

logger = logging.getLogger("cre")


class AppError(Exception):
    """`code` is a stable machine-readable identifier that the frontend translates (with `params`).
    `message` is an English fallback only."""

    def __init__(self, status_code: int, code: str, message: str, details=None, params: dict | None = None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        self.params = params


def not_found(entity: str = "Record") -> AppError:
    return AppError(404, "NOT_FOUND", f"{entity} not found", params={"entity": entity.lower()})


def bad_request(message: str, code: str = "BAD_REQUEST", details=None, params: dict | None = None) -> AppError:
    return AppError(400, code, message, details, params)


def conflict(message: str, code: str = "CONFLICT", params: dict | None = None) -> AppError:
    return AppError(409, code, message, params=params)


def forbidden(message: str = "You do not have permission to perform this action", code: str = "FORBIDDEN") -> AppError:
    return AppError(403, code, message)


def _body(code, message, details=None, params=None):
    err = {"code": code, "message": message}
    if params:
        err["params"] = params
    if details is not None:
        err["details"] = details
    return {"error": err}


def _jsonable(v):
    return v if isinstance(v, (str, int, float, bool)) or v is None else str(v)


def register_error_handlers(app):
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content=_body(exc.code, exc.message, exc.details, exc.params))

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        details = []
        for e in exc.errors():
            loc = [str(p) for p in e.get("loc", []) if p not in ("body", "query", "path")]
            msg = e.get("msg", "Invalid value")
            if msg.startswith("Value error, "):
                msg = msg[len("Value error, "):]
            ctx = {k: _jsonable(v) for k, v in (e.get("ctx") or {}).items() if k != "error"}
            details.append({"field": ".".join(loc), "type": e.get("type", "value_error"), "params": ctx, "message": msg})
        return JSONResponse(status_code=422, content=_body("VALIDATION_ERROR", "Please correct the highlighted fields", details))

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        code = {401: "UNAUTHENTICATED", 403: "FORBIDDEN", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 413: "PAYLOAD_TOO_LARGE"}.get(exc.status_code, "HTTP_ERROR")
        msg = exc.detail if isinstance(exc.detail, str) else "Request failed"
        if exc.status_code == 404:  # an address the API does not have (e.g. a backend started before a newer frontend)
            code, msg = "ROUTE_NOT_FOUND", "This feature is not available on the running server"
        return JSONResponse(status_code=exc.status_code, content=_body(code, msg))

    @app.exception_handler(PyMongoError)
    async def _database(_: Request, exc: PyMongoError):
        # Unreachable cluster, blocked network access or rejected database credentials: a 503, never a 500.
        unavailable = isinstance(exc, (ConnectionFailure, ConfigurationError)) or (
            isinstance(exc, OperationFailure) and exc.code in (13, 18, 8000))
        if unavailable:
            logger.error("Database unavailable: %s", type(exc).__name__)
            return JSONResponse(status_code=503, content=_body("DATABASE_UNAVAILABLE", "The service is temporarily unavailable. Please try again shortly."))
        logger.exception("Database error: %s", type(exc).__name__)
        return JSONResponse(status_code=500, content=_body("SERVER_ERROR", "An unexpected error occurred"))

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, exc: Exception):
        logger.exception("Unhandled error: %s", type(exc).__name__)
        return JSONResponse(status_code=500, content=_body("SERVER_ERROR", "An unexpected error occurred"))
