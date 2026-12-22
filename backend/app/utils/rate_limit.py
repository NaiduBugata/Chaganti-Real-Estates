"""Rate limiter for authentication and public endpoints.

Counters live in MongoDB (`rate_limits`, expired by a TTL index), so limits hold across every serverless instance and
restart. Fixed windows: a key may be used `limit` times per window.
"""
import os
from datetime import timedelta

from fastapi import Request
from pymongo import ReturnDocument

from app.core.errors import AppError
from app.utils.common import utcnow


def client_ip(request: Request) -> str:
    # On Vercel the platform sets X-Forwarded-For / X-Real-IP itself (client values are overwritten), so they can be
    # trusted there; elsewhere use the socket address so a client cannot pick its own rate-limit key.
    if os.environ.get("VERCEL"):
        ip = (request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for", "").split(",")[0]).strip()
        if ip:
            return ip[:64]
    return request.client.host if request.client else "unknown"


def _db():
    from app.database.mongo import auth_db
    return auth_db().rate_limits


async def check(key: str, limit: int, window_seconds: int) -> None:
    now = utcnow()
    start = int(now.timestamp()) // window_seconds * window_seconds
    doc = await _db().find_one_and_update(
        {"_id": f"{key}:{start}"},
        {"$inc": {"n": 1}, "$setOnInsert": {"key": key, "expires_at": now + timedelta(seconds=window_seconds + 60)}},
        upsert=True, return_document=ReturnDocument.AFTER)
    if doc["n"] > limit:
        retry = max(1, start + window_seconds - int(now.timestamp()))
        raise AppError(429, "RATE_LIMITED", f"Too many attempts. Try again in {max(1, retry // 60) if retry >= 60 else retry} {'minutes' if retry >= 60 else 'seconds'}.",
                       params={"seconds": retry, "minutes": max(1, retry // 60)})


async def reset(key: str) -> None:
    await _db().delete_many({"key": key})
