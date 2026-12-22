"""Create the initial administrator. Idempotent: an existing admin with the same email is left unchanged.

Reads ADMIN_BOOTSTRAP_NAME / ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD from backend/.env,
or prompts for any value that is missing (the password prompt does not echo).

    python -m scripts.bootstrap_admin
    python -m scripts.bootstrap_admin --reset-password   # set a new password for that existing admin
"""
import asyncio
import getpass
import re
import sys

from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.core.security import hash_password
from app.database import mongo
from app.database.indexes import initialize
from app.utils.common import utcnow


def _ask(value: str, prompt: str, secret: bool = False) -> str:
    if value:
        return value.strip()
    if not sys.stdin.isatty():
        print(f"ERROR: {prompt} is not configured in backend/.env and no terminal is available to prompt.")
        sys.exit(1)
    return (getpass.getpass(f"{prompt}: ") if secret else input(f"{prompt}: ")).strip()


async def main() -> None:
    s = get_settings()
    name = _ask(s.ADMIN_BOOTSTRAP_NAME or "Administrator", "Administrator name")
    email = _ask(s.admin_email, "Administrator email").lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        print("ERROR: invalid administrator email")
        sys.exit(1)
    await mongo.connect()
    await initialize(mongo.auth_db(), mongo.private_db(), mongo.approval_db())
    users = mongo.auth_db().users
    existing = await users.find_one({"email": email})
    reset = "--reset-password" in sys.argv
    if existing and existing.get("role") != "admin":
        print("ERROR: that email belongs to a non-admin account. Choose a different administrator email.")
        sys.exit(1)
    if existing and not reset:
        print(f"Administrator {email} already exists. Nothing changed.")
        await mongo.close()
        return
    password = _ask(s.admin_password, "Administrator password", secret=True)
    if len(password) < 12 or not (re.search(r"[A-Za-z]", password) and re.search(r"\d", password)):
        print("ERROR: administrator password must be at least 12 characters with letters and numbers")
        sys.exit(1)
    now = utcnow()
    if existing:
        await users.update_one({"_id": existing["_id"]}, {"$set": {"password_hash": hash_password(password), "password_changed_at": now, "must_change_password": True}})
        await mongo.auth_db().sessions.delete_many({"user_id": existing["_id"]})
        print(f"Password reset for administrator {email}; existing sessions revoked.")
    else:
        # Admins have a unique placeholder mobile so the unique mobile index is satisfied without exposing a phone number.
        try:
            await users.insert_one({"role": "admin", "full_name": name or "Administrator", "email": email, "mobile": f"admin:{email}",
                                    "password_hash": hash_password(password), "status": "approved", "must_change_password": True,
                                    "created_at": now, "updated_at": now, "password_changed_at": now,
                                    "preferences": {"language": None, "language_selected": False, "theme": "light"}})
        except DuplicateKeyError:
            print("Administrator already exists. Nothing changed.")
            await mongo.close()
            return
        print(f"Administrator {email} created. Sign in at {s.FRONTEND_URL}/admin/login")
        print("On first sign-in the administrator must replace this initial password.")
    if s.ADMIN_BOOTSTRAP_PASSWORD:
        print("Recommendation: remove ADMIN_BOOTSTRAP_PASSWORD from backend/.env now that bootstrap is complete.")
    await mongo.close()


if __name__ == "__main__":
    asyncio.run(main())
