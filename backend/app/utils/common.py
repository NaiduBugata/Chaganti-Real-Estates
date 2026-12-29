import math
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from bson import ObjectId
from bson.errors import InvalidId

from app.core.errors import bad_request, not_found


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def add_months(dt: datetime, months: int) -> datetime:
    """Calendar-month arithmetic in UTC; clamps to the last day of shorter months (31 Jan + 1 month = 28/29 Feb)."""
    import calendar
    m = dt.month - 1 + months
    year, month = dt.year + m // 12, m % 12 + 1
    return dt.replace(year=year, month=month, day=min(dt.day, calendar.monthrange(year, month)[1]))


def oid(value, entity: str = "Record") -> ObjectId:
    """Parse an ObjectId; invalid ids are reported as not found (no information leak)."""
    if isinstance(value, ObjectId):
        return value
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        raise not_found(entity)


def oid_or_none(value):
    if value in (None, ""):
        return None
    try:
        return ObjectId(str(value))
    except (InvalidId, TypeError):
        raise bad_request("Invalid reference id", "INVALID_ID")


def sid(value) -> str | None:
    return str(value) if value is not None else None


def iso(dt) -> str | None:
    return dt.isoformat() if dt else None


def contains_regex(text: str) -> dict:
    """Case-insensitive bounded substring match with escaped user input (no regex injection)."""
    return {"$regex": re.escape(text.strip()[:100]), "$options": "i"}


def normalize_mobile(value: str | None) -> str | None:
    if value is None:
        return None
    digits = re.sub(r"\D", "", value)
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    if digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    return digits


def paginate_meta(total: int, page: int, page_size: int) -> dict:
    return {"total": total, "page": page, "page_size": page_size, "pages": max(1, math.ceil(total / page_size)) if page_size else 1}


# ---- money (integer paise) ----

def rupees_to_paise(value) -> int | None:
    if value in (None, ""):
        return None
    try:
        d = Decimal(str(value).replace(",", "").strip())
    except InvalidOperation:
        raise bad_request("Invalid amount", "INVALID_AMOUNT")
    if d < 0 or d > Decimal("100000000000"):
        raise bad_request("Amount out of range", "AMOUNT_RANGE")
    return int((d * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def paise_to_rupees_str(paise: int | None) -> str | None:
    if paise is None:
        return None
    return str((Decimal(paise) / 100).quantize(Decimal("0.01")))


# ---- area ----
SQFT_PER_UNIT = {
    "acre": Decimal("43560"),
    "cent": Decimal("435.6"),       # 1 acre = 100 cents
    "sq_yard": Decimal("9"),        # 1 cent = 48.4 sq yd
    "sq_ft": Decimal("1"),
    "sq_m": Decimal("10.76391041671"),
    "gunta": Decimal("1089"),       # 1 acre = 40 guntas
    "hectare": Decimal("107639.1041671"),  # 10,000 sq m
}
# linear units for plot sides: feet per unit (sides are stored in feet)
FT_PER_LENGTH_UNIT = {"ft": Decimal("1"), "yd": Decimal("3"), "m": Decimal("3.280839895013123")}


def parse_decimal(value, field: str = "value") -> Decimal | None:
    if value in (None, ""):
        return None
    try:
        d = Decimal(str(value).replace(",", "").strip())
    except InvalidOperation:
        raise bad_request(f"Invalid {field}", "INVALID_VALUE", params={"field": field})
    if d < 0 or d > Decimal("1000000000"):
        raise bad_request(f"{field} out of range", "VALUE_RANGE", params={"field": field})
    return d


def to_sqft(area: Decimal | None, unit: str | None) -> float | None:
    if area is None or unit not in SQFT_PER_UNIT:
        return None
    return float(area * SQFT_PER_UNIT[unit])


def convert_area(area: Decimal, from_unit: str, to_unit: str) -> Decimal:
    return area * SQFT_PER_UNIT[from_unit] / SQFT_PER_UNIT[to_unit]


def compute_total_paise(area: Decimal | None, area_unit: str | None, ppu_paise: int | None, price_unit: str | None) -> int | None:
    if area is None or ppu_paise is None or not area_unit or not price_unit:
        return None
    qty = convert_area(area, area_unit, price_unit)
    return int((qty * Decimal(ppu_paise)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
