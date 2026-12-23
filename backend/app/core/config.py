import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "Chaganti Real Estate"
    APP_ENV: str = "development"
    APP_HOST: str = "127.0.0.1"
    APP_PORT: int = 8000

    MONGODB_URI: str = "mongodb://127.0.0.1:27017"
    MONGODB_DATABASE: str = "chaganti_real_estate"
    MONGODB_PRIVATE_DATABASE: str = "cre_private"
    MONGODB_APPROVAL_DATABASE: str = "cre_approvals"
    MONGODB_PRIVATE_URI: str = ""
    MONGODB_APPROVAL_URI: str = ""

    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ALLOWED_ORIGINS: str = "http://localhost:5173"

    SECRET_KEY: str = ""
    SESSION_EXPIRY_HOURS: int = 24
    COOKIE_SECURE: bool = False

    ADMIN_BOOTSTRAP_NAME: str = ""
    ADMIN_BOOTSTRAP_EMAIL: str = ""
    ADMIN_BOOTSTRAP_PASSWORD: str = ""
    # Same as ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD (administrators sign in with an email address).
    # Read only by the one-time setup script; must not stay in the deployed backend's environment.
    ADMIN_USERNAME: str = ""
    ADMIN_PASSWORD: str = ""

    # Reminders. Locally a background loop sends them; on serverless hosting (Vercel) a scheduler calls
    # /api/v1/internal/process-reminders with "Authorization: Bearer <CRON_SECRET>".
    CRON_SECRET: str = ""
    DEAL_REMINDERS_ENABLED: bool = True
    APP_TIMEZONE: str = "Asia/Kolkata"  # reminder times are stored in UTC and shown in this zone

    MAX_IMAGE_SIZE_MB: int = 10
    MAX_DOCUMENT_SIZE_MB: int = 25
    MAX_PROPERTY_IMAGES: int = 20

    LOG_LEVEL: str = "INFO"

    # Optional WhatsApp Business Cloud API (official Meta API). Leave empty to disable. Never exposed to the frontend.
    # Official WhatsApp Business Cloud API (Meta). Backend only; never sent to the browser.
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_CLOUD_TOKEN: str = ""  # older name for WHATSAPP_ACCESS_TOKEN, still read
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_BUSINESS_ACCOUNT_ID: str = ""
    WHATSAPP_API_VERSION: str = "v21.0"
    WHATSAPP_APP_ID: str = ""  # only needed by scripts/whatsapp_templates.py to upload the sample header image
    WHATSAPP_TEMPLATE_PREFIX: str = "chaganti_property"
    # Web Push (VAPID) for follow-up reminders. The private key stays in backend/.env only.
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:admin@example.com"
    REMINDER_POLL_SECONDS: int = 15

    @field_validator("APP_ENV")
    @classmethod
    def _env(cls, v: str) -> str:
        v = v.strip().lower()
        if v not in {"development", "test", "production"}:
            raise ValueError("APP_ENV must be development, test or production")
        return v

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def serverless(self) -> bool:
        """True on Vercel: no background loop, no schema work at start-up (run scripts.setup_production once instead)."""
        return bool(os.environ.get("VERCEL"))

    @property
    def admin_email(self) -> str:
        return self.ADMIN_BOOTSTRAP_EMAIL or self.ADMIN_USERNAME

    @property
    def admin_password(self) -> str:
        return self.ADMIN_BOOTSTRAP_PASSWORD or self.ADMIN_PASSWORD

    @property
    def private_uri(self) -> str:
        return self.MONGODB_PRIVATE_URI or self.MONGODB_URI

    @property
    def approval_uri(self) -> str:
        return self.MONGODB_APPROVAL_URI or self.MONGODB_URI

    @model_validator(mode="after")
    def _validate(self):
        if len(self.SECRET_KEY) < 32:
            raise ValueError("SECRET_KEY must be set to a random value of at least 32 characters")
        if not (1 <= self.SESSION_EXPIRY_HOURS <= 168):
            raise ValueError("SESSION_EXPIRY_HOURS must be between 1 and 168")
        for name in ("MAX_IMAGE_SIZE_MB", "MAX_DOCUMENT_SIZE_MB", "MAX_PROPERTY_IMAGES"):
            if not (1 <= getattr(self, name) <= 100):
                raise ValueError(f"{name} must be between 1 and 100")
        if "*" in self.CORS_ALLOWED_ORIGINS:
            raise ValueError("Wildcard CORS origins are not allowed")
        if self.serverless and not self.is_production and not os.environ.get("CRE_SETUP_SCRIPT"):
            # Never let a hosted deployment fall back to development defaults (localhost MongoDB).
            raise ValueError("Vercel deployments require APP_ENV=production in the project's Environment Variables")
        if self.is_production:
            # Never fall back to a local database in production: every URI must be given explicitly.
            if "MONGODB_URI" not in self.model_fields_set:
                raise ValueError("Production requires MONGODB_URI (MongoDB Atlas)")
            for uri in (self.MONGODB_URI, self.MONGODB_PRIVATE_URI, self.MONGODB_APPROVAL_URI):
                host = (urlparse(uri).hostname or "") if uri else ""
                if host in ("localhost", "127.0.0.1", "::1") or (uri and not (uri.startswith("mongodb+srv://") or "tls=true" in uri.lower() or "ssl=true" in uri.lower())):
                    raise ValueError("Production MongoDB URIs must point to MongoDB Atlas over TLS (mongodb+srv://...)")
            if self.serverless and len(self.CRON_SECRET) < 32:
                raise ValueError("Production on Vercel requires CRON_SECRET (at least 32 random characters)")
            if not self.COOKIE_SECURE:
                raise ValueError("COOKIE_SECURE must be true in production")
            if any(not o.startswith("https://") for o in self.cors_origins):
                raise ValueError("Production CORS origins must use https")
            if os.environ.get("CRE_SETUP_SCRIPT"):
                pass  # one-time setup runs with a database-owner URI (MONGODB_SETUP_URI) for all three databases
            elif not self.MONGODB_PRIVATE_URI or not self.MONGODB_APPROVAL_URI:
                raise ValueError("Production requires separate MONGODB_PRIVATE_URI and MONGODB_APPROVAL_URI")
            uris = {self.MONGODB_URI, self.MONGODB_PRIVATE_URI, self.MONGODB_APPROVAL_URI}
            if os.environ.get("CRE_SETUP_SCRIPT"):
                uris = {self.MONGODB_URI}
            elif len(uris) != 3:
                raise ValueError("Production must use separate restricted database users for each database")
            for uri in uris:
                if not urlparse(uri).username:
                    raise ValueError("Production MongoDB URIs must include restricted credentials")
            if (self.ADMIN_BOOTSTRAP_PASSWORD or self.ADMIN_PASSWORD) and not os.environ.get("CRE_SETUP_SCRIPT"):
                raise ValueError("Remove ADMIN_PASSWORD / ADMIN_BOOTSTRAP_PASSWORD from the deployed backend's environment (they are only for scripts.setup_production)")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
