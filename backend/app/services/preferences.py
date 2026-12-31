"""Account-level preferences (language and theme) stored on the user document in the auth database.

MongoDB is the source of truth; the browser may only cache these values."""
from pydantic import BaseModel, ConfigDict
from typing import Literal

from app.database.mongo import auth_db
from app.utils.common import utcnow

LANGUAGES = ("en", "te")
DEFAULT_PREFERENCES = {"language": None, "language_selected": False, "theme": "light"}


class LanguageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    language: Literal["en", "te"]


class TourIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    completed: bool


class ThemeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    theme: Literal["light", "dark"]


def account_prefs(user: dict) -> dict:
    p = {**DEFAULT_PREFERENCES, **(user.get("preferences") or {})}
    lang = p.get("language") if p.get("language") in LANGUAGES else None
    return {"language": lang, "language_selected": bool(p.get("language_selected") and lang), "theme": p.get("theme") if p.get("theme") in ("light", "dark") else "light",
            "tour_completed": bool(p.get("tour_completed"))}


async def set_language(user: dict, language: str) -> dict:
    # Identity comes only from the authenticated session's user document.
    await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"preferences.language": language, "preferences.language_selected": True, "updated_at": utcnow()}})
    user.setdefault("preferences", {}).update(language=language, language_selected=True)
    return {"success": True, "language": language, "language_selected": True}


async def set_tour(user: dict, completed: bool) -> dict:
    """The guided app tour is shown once per account (web and mobile share this flag); Help & Support can replay it."""
    await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"preferences.tour_completed": completed, "updated_at": utcnow()}})
    user.setdefault("preferences", {})["tour_completed"] = completed
    return {"success": True, "tour_completed": completed}


async def set_theme(user: dict, theme: str) -> None:
    await auth_db().users.update_one({"_id": user["_id"]}, {"$set": {"preferences.theme": theme}})
    user.setdefault("preferences", {})["theme"] = theme
