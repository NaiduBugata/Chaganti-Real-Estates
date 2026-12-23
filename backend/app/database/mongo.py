"""MongoDB connections.

Three logical databases are used, each through its own client so that production
deployments can supply separate restricted database users:

* auth database      (MONGODB_DATABASE)          users, sessions, counters
* private database   (MONGODB_PRIVATE_DATABASE)  agent business data and private files
* approval database  (MONGODB_APPROVAL_DATABASE) registration applications, plan submissions

Administrator services only ever receive the auth and approval databases.
"""
import asyncio

from gridfs import AsyncGridFSBucket
from pymongo import AsyncMongoClient

from app.core.config import get_settings


class _Mongo:
    auth_client: AsyncMongoClient | None = None
    private_client: AsyncMongoClient | None = None
    approval_client: AsyncMongoClient | None = None
    loop = None


_m = _Mongo()


def _client(uri: str) -> AsyncMongoClient:
    # Small pools and bounded timeouts suit serverless functions (many short-lived instances) and a local server alike.
    # mongodb+srv:// URIs (MongoDB Atlas) use TLS automatically.
    return AsyncMongoClient(uri, serverSelectionTimeoutMS=8000, connectTimeoutMS=8000, socketTimeoutMS=30000,
                            maxPoolSize=10, minPoolSize=0, maxIdleTimeMS=60000, retryWrites=True, retryReads=True,
                            tz_aware=True, uuidRepresentation="standard", appname="chaganti-real-estate")


def _loop():
    try:
        return asyncio.get_running_loop()
    except RuntimeError:
        return None


def _ensure() -> None:
    """Clients are created once per process and reused across requests. They are created lazily (no network until the
    first query), and again only if the process starts a new event loop, which a serverless runtime may do."""
    loop = _loop()
    if _m.auth_client is not None and _m.loop is loop:
        return
    s = get_settings()
    _m.auth_client = _client(s.MONGODB_URI)
    _m.private_client = _client(s.private_uri)
    _m.approval_client = _client(s.approval_uri)
    _m.loop = loop


async def connect() -> None:
    _ensure()
    for c in (_m.auth_client, _m.private_client, _m.approval_client):
        await c.admin.command("ping")


async def close() -> None:
    for c in (_m.auth_client, _m.private_client, _m.approval_client):
        if c is not None:
            await c.close()
    _m.auth_client = _m.private_client = _m.approval_client = None


def auth_db():
    _ensure()
    return _m.auth_client[get_settings().MONGODB_DATABASE]


def private_db():
    _ensure()
    return _m.private_client[get_settings().MONGODB_PRIVATE_DATABASE]


def approval_db():
    _ensure()
    return _m.approval_client[get_settings().MONGODB_APPROVAL_DATABASE]


def private_files() -> AsyncGridFSBucket:
    return AsyncGridFSBucket(private_db(), bucket_name="private_files")


def review_files() -> AsyncGridFSBucket:
    return AsyncGridFSBucket(approval_db(), bucket_name="review_files")


async def ping() -> bool:
    """True only when all three databases accept their own user's credentials and read access."""
    try:
        _ensure()
        await asyncio.gather(*(db.list_collection_names() for db in (auth_db(), private_db(), approval_db())))
        return True
    except Exception:  # noqa: BLE001
        return False
