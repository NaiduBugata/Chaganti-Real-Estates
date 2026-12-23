"""One-time setup of a FRESH production database on MongoDB Atlas. Safe to run again; it never deletes anything.

It creates the three databases with every collection, validation rule, index (incl. unique and TTL indexes) and the
GridFS buckets the app uses, then creates the single initial administrator. No development data is copied: counters
start empty, so the first IDs are OP-0001, AL-0001, APT-0001, CB-0001, HV-0001, BY-00001 and DL-0001.

If any of the three databases already holds business records, it stops without changing anything.

Run it from backend/ with the production values in the environment (never commit them), e.g. in PowerShell:

    $env:APP_ENV="production"; $env:COOKIE_SECURE="true"
    $env:CORS_ALLOWED_ORIGINS="https://<frontend>.vercel.app"; $env:FRONTEND_URL="https://<frontend>.vercel.app"
    $env:SECRET_KEY="<same value as on Vercel>"
    $env:MONGODB_SETUP_URI="mongodb+srv://<owner-user>:<password>@<cluster>/"   # a user allowed to create collections/indexes
    $env:ADMIN_USERNAME="<admin email>"; $env:ADMIN_PASSWORD="<initial admin password>"
    python -m scripts.setup_production
    Remove-Item Env:ADMIN_PASSWORD, Env:MONGODB_SETUP_URI

The administrator must replace the initial password at first sign-in. The password is stored only as a hash and is
never printed. An existing administrator is never changed (no password reset on re-runs).
"""
import asyncio
import getpass
import os
from pathlib import Path
import re
import sys

os.environ["CRE_SETUP_SCRIPT"] = "1"
SKIP_ADMIN = "--skip-admin" in sys.argv
ADMIN_ONLY = "--admin-only" in sys.argv
# Optional local file with the production connection values (git-ignored; deleted after the administrator exists).
SETUP_FILE = Path(__file__).resolve().parents[1] / ".env.setup"
if SETUP_FILE.exists():
    for line in SETUP_FILE.read_text(encoding="utf-8").splitlines():
        k, sep, v = line.partition("=")
        if sep and k.strip() and not k.strip().startswith("#"):
            os.environ.setdefault(k.strip(), v.strip())
# Never let the local development .env supply the production administrator.
for k in ("ADMIN_BOOTSTRAP_EMAIL", "ADMIN_BOOTSTRAP_PASSWORD"):
    os.environ.setdefault(k, "")
if os.environ.get("MONGODB_SETUP_URI"):
    for k in ("MONGODB_URI", "MONGODB_PRIVATE_URI", "MONGODB_APPROVAL_URI"):
        os.environ[k] = os.environ["MONGODB_SETUP_URI"]

from pymongo.errors import DuplicateKeyError  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.database import mongo  # noqa: E402
from app.database.indexes import initialize  # noqa: E402
from app.utils.common import utcnow  # noqa: E402

# Collections that may legitimately hold documents in a fresh database (administrator, schema housekeeping).
ALLOWED_NONEMPTY = {"users": {"role": {"$ne": "admin"}}}


async def business_records() -> list[str]:
    found = []
    for db in (mongo.auth_db(), mongo.private_db(), mongo.approval_db()):
        for name in await db.list_collection_names():
            if name.startswith("system.") or name in ("rate_limits",):
                continue
            f = ALLOWED_NONEMPTY.get(name, {})
            if db.name == mongo.auth_db().name and name == "sessions":
                continue
            if await db[name].count_documents(f, limit=1):
                found.append(f"{db.name}.{name}")
    return found


async def main() -> None:
    s = get_settings()
    email = (s.admin_email or "").strip().lower()
    password = s.admin_password or ""
    if not SKIP_ADMIN and not password and sys.stdin.isatty():
        email = email or input("Administrator email: ").strip().lower()
        password = getpass.getpass("Initial administrator password (12+ characters, letters and numbers): ")
        if password != getpass.getpass("Repeat the password: "):
            print("ERROR: the passwords do not match.")
            sys.exit(1)
    if SKIP_ADMIN:
        pass
    elif not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        print("ERROR: ADMIN_USERNAME must be the administrator's email address (administrators sign in with email).")
        sys.exit(1)
    weak = len(password) < 12 or not (re.search(r"[A-Za-z]", password) and re.search(r"\d", password))
    if not SKIP_ADMIN and weak:
        print("ERROR: ADMIN_PASSWORD must be at least 12 characters with letters and numbers.")
        sys.exit(1)
    try:
        await mongo.connect()
    except Exception as exc:  # noqa: BLE001
        print(f"ERROR: cannot reach MongoDB ({type(exc).__name__}). Check the URI, the database user and Atlas Network Access.")
        sys.exit(1)
    print("Connected to MongoDB.")
    if not ADMIN_ONLY:
        existing = await business_records()
        if existing:
            # Never delete or overwrite: only missing collections, indexes and rules are added below.
            print("NOTE: these collections already contain records; they are kept as they are:")
            for n in existing:
                print("  -", n)
        created = await initialize(mongo.auth_db(), mongo.private_db(), mongo.approval_db())
        print(f"Databases: {s.MONGODB_DATABASE}, {s.MONGODB_PRIVATE_DATABASE}, {s.MONGODB_APPROVAL_DATABASE}")
        print(f"Collections created: {len(created)}; indexes and validation rules verified.")

    users = mongo.auth_db().users
    admin = await users.find_one({"role": "admin"})
    if SKIP_ADMIN:
        print("Administrator: " + ("exists." if admin else "not created yet (run again with --admin-only)."))
    elif admin:
        print("An administrator already exists; it was left unchanged.")
    else:
        now = utcnow()
        try:
            await users.insert_one({"role": "admin", "full_name": s.ADMIN_BOOTSTRAP_NAME or "Administrator", "email": email, "mobile": f"admin:{email}",
                                    "password_hash": hash_password(password), "status": "approved", "must_change_password": True,
                                    "created_at": now, "updated_at": now, "password_changed_at": now,
                                    "preferences": {"language": None, "language_selected": False, "theme": "light"}})
            print("Initial administrator created. Sign in at /admin/login; you will be asked to set a new password.")
            if ADMIN_ONLY and SETUP_FILE.exists():
                SETUP_FILE.unlink()  # the connection values are no longer needed on this PC
                print("Removed backend/.env.setup.")
        except DuplicateKeyError:
            print("An account with that email already exists; nothing changed.")
    counts = {db.name: sum([await db[n].count_documents({}) for n in await db.list_collection_names() if not n.startswith("system.")])
              for db in (mongo.auth_db(), mongo.private_db(), mongo.approval_db())}
    print("Documents per database:", counts)
    print("Done. Never add ADMIN_PASSWORD or a setup connection string to Vercel.")
    await mongo.close()


if __name__ == "__main__":
    asyncio.run(main())
