"""Derived property values, recomputed on every save (mirrors frontend/src/utils/calc.js).

All arithmetic uses Decimal at full precision; values are stored as strings (areas rounded to 2 places,
money to the paisa). A value is left out when its inputs are missing, zero (for divisors) or invalid.
Dimension-based areas are estimates: four sides cannot give the exact area of an irregular plot.
"""
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

SQFT_PER = {"acre": Decimal("43560"), "cent": Decimal("435.6"), "sq_yard": Decimal("9"), "sq_ft": Decimal("1"), "sq_m": Decimal("10.76391041671")}
SQM_PER_ACRE = Decimal("4046.8564224")
TWO = Decimal("0.01")


def dec(v) -> Decimal | None:
    if v in (None, ""):
        return None
    try:
        d = Decimal(str(v).replace(",", ""))
    except InvalidOperation:
        return None
    return d if d.is_finite() and d >= 0 else None


def _q(d: Decimal | None) -> str | None:
    return format(d.quantize(TWO, rounding=ROUND_HALF_UP), "f") if d is not None else None


def floor_list(text) -> list[Decimal]:
    out = []
    for part in str(text or "").replace(";", ",").split(","):
        d = dec(part.strip())
        if d is not None and d > 0:
            out.append(d)
    return out


def dims_estimate(d: dict) -> dict | None:
    """Average length = (E + W) / 2, average width = (N + S) / 2, area sq ft = length × width (an estimate)."""
    e, w, n, s = (dec(d.get(k)) for k in ("dim_east", "dim_west", "dim_north", "dim_south"))
    if None in (e, w, n, s):
        return None
    length, width = (e + w) / 2, (n + s) / 2
    sqft = length * width
    if sqft <= 0:
        return None
    return {"avg_length": length, "avg_width": width, "sqft": sqft, "sq_yards": sqft / 9, "cents": sqft / SQFT_PER["cent"]}


def compute(category: str, doc: dict) -> dict:
    """doc: the property document being saved (details, total_area, area_unit, total_price_paise, ...)."""
    d = doc.get("details") or {}
    out: dict[str, Decimal] = {}
    price = Decimal(doc["total_price_paise"]) / 100 if doc.get("total_price_paise") is not None else None
    est = dims_estimate(d)
    if est and category in ("open_plot", "commercial_building", "house_villa"):
        out.update(avg_length_ft=est["avg_length"], avg_width_ft=est["avg_width"], est_area_sqft=est["sqft"],
                   est_area_sq_yards=est["sq_yards"], est_area_cents=est["cents"])

    if category == "open_plot":
        verified = doc.get("area_basis") == "verified"
        sqft = (dec(doc.get("total_area")) or 0) * 9 if verified or not est else est["sqft"]  # estimate kept at full precision
        if sqft:
            out.update(area_sq_yards=sqft / 9, area_sqft=sqft, area_cents=sqft / SQFT_PER["cent"])
    elif category == "agricultural_land":
        area, unit = dec(doc.get("total_area")), doc.get("area_unit")
        if area and unit in SQFT_PER:
            acres = area * SQFT_PER[unit] / SQFT_PER["acre"]
            out.update(total_acres=acres, total_cents=acres * 100, area_sq_yards=acres * 4840, area_sqft=acres * 43560, area_sqm=acres * SQM_PER_ACRE)
    elif category == "apartment":
        flat = dec(doc.get("total_area"))
        if flat and price is not None:
            out["price_per_sqft"] = price / flat
    elif category == "commercial_building":
        floors = floor_list(d.get("floor_areas"))
        built = sum(floors, Decimal(0)) if floors else dec(doc.get("total_area"))
        if built:
            out["built_up_sqft"] = built
            if price is not None:
                out["price_per_sqft"] = price / built
        rent = dec(d.get("rental_amount"))
        if rent:
            yearly = d.get("rental_period") == "yearly"
            annual = rent if yearly else rent * 12
            out.update(annual_rent=annual, monthly_rent=annual / 12)
            if price:
                out.update(gross_yield_percent=annual / price * 100, recovery_years=price / annual)
    elif category == "house_villa":
        if est and price is not None:
            out["price_per_sq_yard"] = price / est["sq_yards"]
        built = dec(d.get("built_up_sft"))
        if built:
            out["built_up_sqft"] = built
            if price is not None:
                out["price_per_sqft"] = price / built
    return {k: _q(v) for k, v in out.items() if v is not None}
