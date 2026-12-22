"""Rule-based buyer/property matching, restricted to the authenticated agent's inventory."""
from app.repositories.owned import AgentRepo
from app.services.serializers import _money, property_brief
from app.utils.common import SQFT_PER_UNIT


def property_facings(p: dict) -> list[str]:
    """Every direction recorded on the property: road facing(s), main entrance and building facing."""
    d = p.get("details") or {}
    out = list(p.get("road_facings") or ([p["facing"]] if p.get("facing") else []))
    out += [d[k] for k in ("entrance_facing", "building_facing") if d.get(k)]
    return [x for i, x in enumerate(out) if x not in ("any", "not_specified") and x not in out[:i]]


def req_facings(r: dict) -> list[str]:
    return list(r.get("facings") or ([r["facing"]] if r.get("facing") else []))


def comparison(p: dict, r: dict) -> dict:
    """Budget and area comparison, with both areas in the buyer's unit (areas are normalised to sq ft first)."""
    price, hi = p.get("total_price_paise"), r.get("max_budget_paise")
    out = {"property_price": _money(price), "buyer_max_budget": _money(hi), "budget_difference": None, "budget_status": None}
    if price is not None and hi is not None:
        out["budget_difference"] = _money(hi - price)
        out["budget_status"] = "within" if price <= hi else "above"
    unit = r.get("area_unit") or "sq_ft"
    per = float(SQFT_PER_UNIT[unit])
    area = p.get("area_sqft")
    out.update(area_unit=unit, property_area=round(area / per, 2) if area else None,
               required_min=round(r["min_sqft"] / per, 2) if r.get("min_sqft") else None,
               required_max=round(r["max_sqft"] / per, 2) if r.get("max_sqft") else None, area_difference=None)
    lo, mx = r.get("min_sqft"), r.get("max_sqft")
    target = lo if lo and (not mx or mx == lo) else (mx if mx and not lo else None)
    if area and target:
        out["area_difference"] = round((area - target) / per, 2)
    wanted = req_facings(r)
    have = property_facings(p)
    if wanted and "any" not in wanted:
        out["facing_matched"] = [x for x in wanted if x in have]
        out["facing_unmatched"] = [x for x in wanted if x not in have]
    out["property_facings"] = have
    out["property_road_distance_m"] = p.get("road_distance_m")
    out["buyer_max_road_distance_m"] = r.get("max_road_distance_m")
    return out


def _norm(s):
    return (s or "").strip().lower()


def _score(p: dict, r: dict) -> tuple[int, int, list, list]:
    matched, missed = [], []

    # location: village > mandal > district > state, or any additional preferred location
    locs = {_norm(x) for x in (r.get("locations") or [])}
    place = {_norm(p.get(k)) for k in ("village", "mandal", "district", "state")} - {""}
    loc_keys = [k for k in ("village", "mandal", "district", "state") if r.get(k)]
    if loc_keys or locs:
        hit = any(_norm(r.get(k)) and _norm(r.get(k)) == _norm(p.get(k)) for k in loc_keys) or bool(locs & place)
        exact = all(_norm(r.get(k)) == _norm(p.get(k)) for k in loc_keys) if loc_keys else bool(locs & place)
        (matched if exact else missed).append("location")
        if hit and not exact:
            matched.append("nearby location")

    price = p.get("total_price_paise")
    lo, hi = r.get("min_budget_paise"), r.get("max_budget_paise")
    if lo is not None or hi is not None:
        if price is None:
            missed.append("budget")
        elif (lo is None or price >= lo) and (hi is None or price <= hi):
            matched.append("budget")
        elif hi is not None and price <= hi * 1.15 and (r.get("budget_flexible") or price <= hi * 1.10):
            matched.append("near budget")
            missed.append("budget")
        else:
            missed.append("budget")

    area = p.get("area_sqft")
    amin, amax = r.get("min_sqft"), r.get("max_sqft")
    if amin is not None or amax is not None:
        if area is None:
            missed.append("area")
        elif (amin is None or area >= amin) and (amax is None or area <= amax):
            matched.append("area")
        elif (amin is None or area >= amin * 0.85) and (amax is None or area <= amax * 1.15):
            matched.append("near area")
            missed.append("area")
        else:
            missed.append("area")

    wanted = req_facings(r)
    if wanted and "any" not in wanted:
        (matched if set(wanted) & set(property_facings(p)) else missed).append("facing")

    mx = r.get("max_road_distance_m")
    if mx is not None:
        dist = p.get("road_distance_m")
        (matched if dist is not None and dist <= mx else missed).append("road distance")

    bhk = (r.get("details") or {}).get("bhk")
    if bhk and p.get("category") == "apartment":
        (matched if (p.get("details") or {}).get("bhk") == bhk else missed).append("bhk")

    if p.get("status") == "available":
        matched.append("available")
    else:
        missed.append("availability")

    strong = len([m for m in matched if not m.startswith(("near", "nearby"))])
    weak = len([m for m in matched if m.startswith(("near", "nearby"))])
    return strong * 10 + weak * 4, len(missed), matched, missed


async def match_properties(repo: AgentRepo, requirements: list[dict]) -> list[dict]:
    results: dict = {}
    for r in requirements:
        filt = {"status": {"$in": ["available", "under_negotiation", "on_hold"]}, "is_draft": {"$ne": True}}
        if r.get("category"):
            filt["category"] = r["category"]
        candidates = await repo.properties.find(filt, sort=[("updated_at", -1)], limit=500)
        for p in candidates:
            score, missed_count, matched, missed = _score(p, r)
            if score <= 10 and missed_count:  # only availability matched
                continue
            kind = "exact" if missed_count == 0 else "partial"
            key = p["_id"]
            if key not in results or results[key]["score"] < score:
                results[key] = {"property": property_brief(p), "match_type": kind, "score": score, "matched": matched, "missed": missed,
                                "requirement_id": str(r["_id"]), "comparison": comparison(p, r)}
    ordered = sorted(results.values(), key=lambda x: (x["match_type"] != "exact", -x["score"]))
    return ordered[:50]
