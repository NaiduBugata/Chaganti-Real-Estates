from pydantic_core import PydanticCustomError
import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.models import constants as C


class Strict(BaseModel):
    """Request base: unknown fields are rejected, preventing mass assignment of ownership,
    status or role fields."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def _mobile(v: str | None) -> str | None:
    if v is None or v == "":
        return None
    digits = re.sub(r"\D", "", v)
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    if digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise PydanticCustomError("invalid_mobile", "Enter a valid 10-digit Indian mobile number")
    return digits


def _choice(options: dict):
    def check(v):
        if v in (None, ""):
            return None
        if v not in options:
            raise PydanticCustomError("invalid_option", "Invalid option")
        return v
    return check


def _money(v):
    if v in (None, ""):
        return None
    s = str(v).replace(",", "").strip()
    if not re.fullmatch(r"\d{1,12}(\.\d{1,2})?", s):
        raise PydanticCustomError("invalid_amount", "Enter a valid amount in rupees")
    return s


def _decimal(v):
    if v in (None, ""):
        return None
    s = str(v).replace(",", "").strip()
    if not re.fullmatch(r"\d{1,10}(\.\d{1,4})?", s):
        raise PydanticCustomError("invalid_number", "Enter a valid number")
    return s


Mobile = Annotated[str, AfterValidator(_mobile)]
OptMobile = Annotated[str | None, AfterValidator(_mobile)]
Name = Annotated[str, StringConstraints(min_length=2, max_length=120)]
Short = Annotated[str, StringConstraints(max_length=120)]
Medium = Annotated[str, StringConstraints(max_length=300)]
Long = Annotated[str, StringConstraints(max_length=4000)]
Money = Annotated[str | int | float | None, AfterValidator(_money)]
Dec = Annotated[str | int | float | None, AfterValidator(_decimal)]
Password = Annotated[str, StringConstraints(min_length=10, max_length=128, strip_whitespace=False)]
OptEmail = EmailStr | None

Category = Annotated[str | None, AfterValidator(_choice(C.PROPERTY_CATEGORIES))]
AreaUnit = Annotated[str | None, AfterValidator(_choice(C.AREA_UNITS))]
Facing = Annotated[str | None, AfterValidator(_choice(C.FACINGS))]


def choice(options: dict):
    return Annotated[str | None, AfterValidator(_choice(options))]


def strong_password(v: str) -> str:
    if not (re.search(r"[A-Za-z]", v) and re.search(r"\d", v)):
        raise PydanticCustomError("weak_password", "Password must contain letters and numbers")
    return v


StrongPassword = Annotated[Password, AfterValidator(strong_password)]

Sort = Literal["newest", "oldest", "price_asc", "price_desc", "name_asc", "updated"]
_ = Field  # re-export convenience
