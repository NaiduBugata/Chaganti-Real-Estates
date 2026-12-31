import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, agents, app_releases, auth, buyers, catalogue, deals, internal, public, notifications, plans, properties, sellers, share, uploads
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.database import mongo
from app.database.indexes import initialize
from app.middleware.security import SecurityMiddleware
from app.models.constants import meta
from app.services import reminders

settings = get_settings()
logging.basicConfig(level=settings.LOG_LEVEL.upper(), format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("cre")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.serverless:
        # Vercel: no schema work and no background loop per instance. Collections and indexes are created once by
        # `python -m scripts.setup_production`; reminders are sent by a scheduler calling /internal/process-reminders.
        logger.info("Serverless start: database connects on first use")
        yield
        return
    await mongo.connect()
    await initialize(mongo.auth_db(), mongo.private_db(), mongo.approval_db())  # idempotent, non-destructive
    logger.info("Connected to MongoDB; collections and indexes verified")
    stop = asyncio.Event()
    task = asyncio.create_task(reminders.scheduler_loop(stop))  # local reminders (safe with several processes)
    yield
    stop.set()
    task.cancel()
    try:
        await task
    except (asyncio.CancelledError, Exception):  # noqa: BLE001
        pass
    await mongo.close()


docs = not settings.is_production
app = FastAPI(title=f"{settings.APP_NAME} API", version="1.0.0", lifespan=lifespan,
              docs_url="/docs" if docs else None, redoc_url=None, openapi_url="/openapi.json" if docs else None)

app.add_middleware(SecurityMiddleware)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"], allow_headers=["Content-Type", "X-CSRF-Token"])
register_error_handlers(app)

api = APIRouter(prefix="/api/v1")


@api.get("/health", tags=["system"])
async def health():
    ok = await mongo.ping()
    return {"status": "ok" if ok else "degraded", "database": "connected" if ok else "unavailable", "environment": settings.APP_ENV}


@api.get("/meta", tags=["system"])
async def get_meta():
    return meta()


for r in (auth.router, agents.router, sellers.router, properties.router, buyers.router, plans.router, catalogue.router, uploads.router, notifications.router, deals.router, internal.router, share.router, admin.router, public.router, app_releases.router):
    api.include_router(r)
app.include_router(api)


@app.get("/", include_in_schema=False)
async def root():
    return {"name": settings.APP_NAME, "api": "/api/v1", "health": "/api/v1/health"}
