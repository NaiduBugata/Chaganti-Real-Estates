from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from app.core.errors import AppError, bad_request
from app.models.constants import DIRECTIONS, FACINGS, METRES_PER, PROPERTY_FIELDS, REQUIRED_TO_PUBLISH
from app.services import calc
from app.services.agent_events import log_activity
from app.repositories.owned import AgentRepo
from app.services.file_service import delete_private
from app.utils.common import compute_total_paise, contains_regex, normalize_mobile, oid_or_none, parse_decimal, rupees_to_paise, to_sqft


TWO = Decimal("0.01")


def clean_details(category: str | None, details: dict) -> dict:
    """Keep only the fields defined for the category, validating each value."""
    spec = PROPERTY_FIELDS.get(category or "", {})
    out = {}
    for key, value in (details or {}).items():
        f = spec.get(key)
        if f is None or value in (None, ""):
            continue
        if f["type"] == "number":
            try:
                d = Decimal(str(value).replace(",", ""))
            except InvalidOperation:
                raise bad_request(f"{f['label']} must be a number", "FIELD_NUMBER", params={"field": key})
            if d < 0 or d > Decimal(str(f.get("max", "10000000000"))):
                raise bad_request(f"{f['label']} is out of range", "FIELD_RANGE", params={"field": key})
            out[key] = format(d.normalize(), "f")
        elif f["type"] == "select":
            if str(value) not in f["options"]:
                raise bad_request(f"Invalid option for {f['label']}", "FIELD_OPTION", params={"field": key})
            out[key] = str(value)
        elif f["type"] == "numlist":
            nums = []
            for part in str(value).replace(";", ",").split(","):
                part = part.strip()
                if not part:
                    continue
                try:
                    x = Decimal(part)
                except InvalidOperation:
                    raise bad_request(f"{f['label']} must be numbers", "FIELD_NUMBER", params={"field": key})
                if not x.is_finite() or x < 0 or x > Decimal("10000000"):
                    raise bad_request(f"{f['label']} is out of range", "FIELD_RANGE", params={"field": key})
                nums.append(format(x.normalize(), "f"))
            if len(nums) > 200:
                raise bad_request(f"{f['label']} is out of range", "FIELD_RANGE", params={"field": key})
            if nums:
                out[key] = ",".join(nums)
        elif f["type"] == "facing":
            if str(value) not in FACINGS:
                raise bad_request(f"Invalid option for {f['label']}", "FIELD_OPTION", params={"field": key})
            out[key] = str(value)
        else:
            out[key] = str(value).strip()[:2000 if f["type"] == "longtext" else 300]
    return out


def estimated_plot_sq_yards(details: dict) -> Decimal | None:
    """Open plot estimate: ((East + West) / 2 × (North + South) / 2) / 9, from dimensions in feet."""
    try:
        e, w, n, s = (Decimal(details[k]) for k in ("dim_east", "dim_west", "dim_north", "dim_south"))
    except (KeyError, InvalidOperation):
        return None
    sq_yd = ((e + w) / 2) * ((n + s) / 2) / 9
    return sq_yd if sq_yd > 0 else None  # full precision; rounded only when stored for display


async def resolve_seller(repo: AgentRepo, data):
    """Existing seller (must belong to this agent) or a quick new one; an existing seller with the same mobile is reused."""
    if data.seller_id:
        seller_id = oid_or_none(data.seller_id)
        if not seller_id or not await repo.sellers.exists(seller_id):
            raise bad_request("Selected seller was not found", "INVALID_SELLER")
        return seller_id
    if data.new_seller:
        mobile = normalize_mobile(data.new_seller.mobile)
        existing = await repo.sellers.find_one({"mobile": mobile})
        if existing:
            return existing["_id"]
        name = data.new_seller.full_name
        s = await repo.sellers.insert({"full_name": name, "mobile": mobile, "name_lower": name.lower(), "status": "new",
                                       "seller_ref": await repo.next_ref("seller", "SL")})
        await log_activity(repo, "created", "seller", s["_id"], f"Added seller {name}", {"name": name})
        return s["_id"]
    return None


def distance_m(value, unit) -> float | None:
    """Distance in metres (km x 1000, ft x 0.3048, m x 1). None when no distance was entered."""
    d = parse_decimal(value, "distance")
    if d is None:
        return None
    if not unit:
        raise bad_request("Select a unit for the distance from the main road", "DISTANCE_UNIT_REQUIRED")
    return round(float(d) * METRES_PER[unit], 3)


def normalize_facings(values, allow: set) -> list[str]:
    """Unique, valid direction ids in the given order. "not_specified" / "any" only stand alone."""
    seen = []
    for v in values or []:
        if v not in allow:
            raise bad_request("Invalid facing direction", "FIELD_OPTION", params={"field": "facing"})
        if v not in seen:
            seen.append(v)
    dirs = [v for v in seen if v in DIRECTIONS]
    if dirs:
        return dirs
    return seen[:1]


def auto_title(category: str, title: str | None, d: dict) -> str | None:
    if category == "agricultural_land" or title:
        return title
    parts = {"open_plot": ("venture_name", "plot_number"), "apartment": ("apartment_name", "flat_number"),
             "commercial_building": ("building_name",), "house_villa": ("house_name", "door_number")}[category]
    return " · ".join(d[k] for k in parts if d.get(k)) or None


async def build_property_doc(repo: AgentRepo, data, seller_id=None) -> dict:
    """seller_id: a seller already chosen by the caller (skips seller resolution and creation)."""
    cat = data.category
    details = clean_details(cat, data.details)
    area = parse_decimal(data.total_area, "area")
    unit = data.area_unit
    ppu = rupees_to_paise(data.price_per_unit)
    price_mode, price_unit, total = data.price_mode, data.price_unit or unit, None
    area_basis = None

    if cat == "open_plot":
        unit, price_mode, price_unit = "sq_yard", "per_unit", "sq_yard"
        est = estimated_plot_sq_yards(details)
        if est is not None:
            details["estimated_area_sq_yards"] = format(est.quantize(TWO, rounding=ROUND_HALF_UP), "f")
        if data.area_basis == "verified" and area is not None:
            area_basis = "verified"
        else:
            area, area_basis = est, ("estimated" if est is not None else None)
    elif cat == "agricultural_land" and (details.get("acres") or details.get("cents")):
        # Total acres = acres + cents / 100 (the verified land area entered by the agent)
        area = Decimal(details.get("acres") or 0) + Decimal(details.get("cents") or 0) / 100
        area, unit = (area if area > 0 else None), "acre"
        area_basis = "verified" if area is not None else None
    elif cat in ("apartment", "commercial_building"):
        unit = "sq_ft"
        floors = calc.floor_list(details.get("floor_areas")) if cat == "commercial_building" else []
        if floors:
            area = sum(floors, Decimal(0))  # total built-up area = sum of the floor areas
        if cat == "commercial_building":
            price_mode = "total"
        else:
            price_unit = "sq_ft"  # apartment: price per SFT, or a manual total (price_mode "total")
            if data.total_price in (None, "") and ppu is not None:
                price_mode = "per_unit"
    elif cat == "house_villa":
        price_mode = "total"
        est = calc.dims_estimate(details)  # land area estimate from the four sides; built-up area is kept separately
        area, unit = (est["sq_yards"].quantize(TWO, rounding=ROUND_HALF_UP), "sq_yard") if est else (None, None)
        area_basis = "estimated" if est else None
    if area is not None and not unit:
        raise bad_request("Select a measurement unit for the area", "AREA_UNIT_REQUIRED")
    if price_mode == "per_unit" and not price_unit:
        price_unit = unit

    if price_mode == "per_unit":
        if ppu is not None and area is not None:
            total = compute_total_paise(area, unit, ppu, price_unit)
        elif not data.is_draft:
            raise bad_request("Enter area and price per unit to calculate the total price", "PRICE_CALC_REQUIRED")
    else:
        total = rupees_to_paise(data.total_price)
        ppu, price_unit = (ppu, price_unit) if cat == "apartment" and ppu is not None else (None, None)

    if cat == "open_plot" and area_basis == "estimated" and area is not None:
        area = area.quantize(TWO, rounding=ROUND_HALF_UP)  # stored for display; the total used full precision
    if seller_id is None:
        seller_id = await resolve_seller(repo, data)
    allow = set(DIRECTIONS) | {"not_specified"}
    road = normalize_facings(data.road_facings if data.road_facings else ([data.facing] if data.facing and data.facing != "any" else []), allow)
    if cat == "apartment":
        road = []
    doc = data.model_dump(exclude={"seller_id", "new_seller", "total_price", "price_per_unit", "details", "price_unit", "area_basis",
                                   "total_area", "area_unit", "price_mode", "title", "road_facings", "facing",
                                   "road_distance", "road_distance_unit"})
    doc.update({
        "seller_id": seller_id, "title": (data.title or "").strip() or None, "price_mode": price_mode,
        "total_area": str(area) if area is not None else None, "area_unit": unit if area is not None else None, "area_basis": area_basis,
        "area_sqft": to_sqft(area, unit), "total_price_paise": total, "price_per_unit_paise": ppu, "price_unit": price_unit,
        "details": details, "road_facings": road, "facing": road[0] if road else None,
        "road_distance": data.road_distance, "road_distance_unit": data.road_distance_unit if data.road_distance is not None else None,
        "road_distance_m": distance_m(data.road_distance, data.road_distance_unit),
    })
    doc["calc"] = calc.compute(cat, doc)
    if not data.is_draft:
        missing = [f for f in REQUIRED_TO_PUBLISH[cat] if _empty(doc, f)]
        missing = [f for f in missing if f != "title"]  # optional: an empty title shows the property ID
        if not seller_id:
            missing.insert(0, "seller_id")
        if not any(doc.get(k) for k in ("village", "mandal", "district")):
            missing.append("village")
        if missing:
            raise AppError(422, "INCOMPLETE_PROPERTY", "Complete the required fields or save as a draft",
                           details=[{"field": f, "type": "missing", "params": {}, "message": "Required"} for f in missing])
    return doc


_DOC_KEY = {"total_price": "total_price_paise", "price_per_unit": "price_per_unit_paise"}


def _empty(doc: dict, field: str) -> bool:
    if field.startswith("details."):
        return not doc["details"].get(field[8:])
    if field == "area":
        return doc.get("total_area") in (None, "") and not doc["details"].get("built_up_sft")
    v = doc.get(_DOC_KEY.get(field, field))
    return v in (None, "") or v == []


def parse_facings(raw: str | None) -> list[str]:
    """Comma-separated facing ids from a query string; unknown values are ignored."""
    return [x for x in (raw or "").split(",") if x in FACINGS][:9]


def property_filters(q) -> dict:
    """Build a property filter from validated query parameters (never raw client operators)."""
    f: dict = {}
    if q.get("category"):
        f["category"] = q["category"]
    for loc in ("state", "district", "mandal", "village"):
        if q.get(loc):
            f[loc] = contains_regex(q[loc])
    price = {}
    if q.get("min_price") is not None:
        price["$gte"] = rupees_to_paise(q["min_price"])
    if q.get("max_price") is not None:
        price["$lte"] = rupees_to_paise(q["max_price"])
    if price:
        f["total_price_paise"] = price
    unit = q.get("area_unit") or "sq_ft"
    area = {}
    if q.get("min_area") is not None:
        area["$gte"] = to_sqft(parse_decimal(q["min_area"], "area"), unit)
    if q.get("max_area") is not None:
        area["$lte"] = to_sqft(parse_decimal(q["max_area"], "area"), unit)
    if area:
        f["area_sqft"] = area
    dirs = [x for x in (q.get("facing") or []) if x in FACINGS and x != "any"]
    if dirs:  # any of the chosen directions: road, entrance or building facing
        f["$or"] = [{"facing": {"$in": dirs}}, {"road_facings": {"$in": dirs}}, {"details.entrance_facing": {"$in": dirs}},
                    {"details.building_facing": {"$in": dirs}}]
    if q.get("max_road_distance") is not None:
        f["road_distance_m"] = {"$lte": float(q["max_road_distance"]) * METRES_PER.get(q.get("road_distance_unit") or "m", 1)}
    if q.get("road_access"):
        f["road_access"] = q["road_access"]
    if q.get("negotiable") is not None:
        f["negotiable"] = q["negotiable"]
    if q.get("property_status"):
        f["status"] = q["property_status"]
    if q.get("draft") is not None:
        f["is_draft"] = True if q["draft"] else {"$ne": True}
    return f


async def delete_property_cascade(repo: AgentRepo, prop_id) -> None:
    media = await repo.property_media.find({"property_id": prop_id}, limit=1000)
    for m in media:
        await delete_private(repo.agent_id, m["file_id"])
    await repo.property_media.delete_many({"property_id": prop_id})
    await repo.plans.update_many({"property_id": prop_id}, {"$set": {"property_id": None}})
    await repo.properties.delete(prop_id)


def media_out(m: dict) -> dict:
    return {"id": str(m["_id"]), "kind": m["kind"], "filename": m["filename"], "content_type": m["content_type"], "size": m["size"],
            "is_primary": m.get("is_primary", False), "url": f"/api/v1/files/{m['file_id']}", "created_at": m["created_at"].isoformat()}


async def refresh_primary(repo: AgentRepo, prop_id) -> None:
    photos = await repo.property_media.find({"property_id": prop_id, "kind": "photo"}, sort=[("is_primary", -1), ("sort", 1)], limit=500)
    primary = photos[0] if photos else None
    if primary and not primary.get("is_primary"):
        await repo.property_media.update(primary["_id"], {"is_primary": True}, touch=False)
    count = await repo.property_media.count({"property_id": prop_id})
    await repo.properties.update(prop_id, {"primary_file_id": primary["file_id"] if primary else None, "media_count": count}, touch=False)


async def next_property_ref(repo: AgentRepo, prefix: str) -> str:
    """Next category-wise property ID for this agent (OP-0001, AL-0001, ...), from an atomic counter in
    `property_counters`. The counter is first raised (never lowered) to the highest ID already in use, including the
    earlier shared counter, so existing IDs are kept and never issued twice."""
    import re
    from pymongo import ReturnDocument
    from pymongo.errors import DuplicateKeyError
    from app.database.mongo import private_db
    db = private_db()
    key = {"_id": f"{repo.agent_id}:{prefix}"}
    if not await db.property_counters.find_one(key, {"_id": 1}):
        top = 0
        old = await db.counters.find_one({"_id": f"{repo.agent_id}:property_{prefix.lower()}"})
        top = max(top, int((old or {}).get("seq") or 0))
        rx = re.compile(rf"^{re.escape(prefix)}-(\d+)$")
        async for p in db.properties.find({"agent_id": repo.agent_id, "property_ref": {"$regex": rf"^{re.escape(prefix)}-"}}, {"property_ref": 1}):
            m = rx.match(p.get("property_ref") or "")
            if m:
                top = max(top, int(m.group(1)))
        try:
            await db.property_counters.update_one(key, {"$max": {"seq": top}, "$setOnInsert": {"agent_id": repo.agent_id, "prefix": prefix}}, upsert=True)
        except DuplicateKeyError:  # another request seeded it at the same moment
            await db.property_counters.update_one(key, {"$max": {"seq": top}})
    doc = await db.property_counters.find_one_and_update(key, {"$inc": {"seq": 1}}, return_document=ReturnDocument.AFTER)
    return f"{prefix}-{doc['seq']:04d}"


async def insert_property(repo: AgentRepo, doc: dict, category: str) -> dict:
    """Assigns the permanent per-agent property ID (atomic counter) and stores the property."""
    from app.models.constants import PROPERTY_REF_PREFIX
    from pymongo.errors import DuplicateKeyError
    prefix = PROPERTY_REF_PREFIX[category]
    for _ in range(5):  # the unique (agent_id, property_ref) index is the final guard against a duplicate ID
        ref = await next_property_ref(repo, prefix)
        doc.update(property_ref=ref, media_count=0, primary_file_id=None, title=doc.get("title") or ref)
        doc.pop("_id", None)
        try:
            p = await repo.properties.insert(doc)
            break
        except DuplicateKeyError:
            continue
    else:
        raise AppError(409, "PROPERTY_ID_CONFLICT", "Could not assign a property ID, please try again")
    if p.get("seller_id"):
        await repo.sellers.update(p["seller_id"], {})
    await log_activity(repo, "created", "property", p["_id"], f"Added property {p['title']}", {"name": p["title"]})
    return p
