"""Explicit response shapes for private records (never return raw documents)."""
from app.utils.common import iso, paise_to_rupees_str, sid, utcnow


def _money(p):
    return {"paise": p, "rupees": paise_to_rupees_str(p)} if p is not None else None


def property_brief(p: dict | None) -> dict | None:
    if not p:
        return None
    return {
        "id": sid(p["_id"]), "property_ref": p.get("property_ref"), "title": p.get("title"), "category": p.get("category"),
        "state": p.get("state"), "district": p.get("district"), "mandal": p.get("mandal"), "village": p.get("village"),
        "total_area": p.get("total_area"), "area_unit": p.get("area_unit"), "facing": p.get("facing"),
        "road_facings": p.get("road_facings") or ([p["facing"]] if p.get("facing") and p["facing"] != "any" else []),
        "total_price": _money(p.get("total_price_paise")), "negotiable": p.get("negotiable"), "status": p.get("status"),
        "is_draft": bool(p.get("is_draft")), "area_basis": p.get("area_basis"), "seller_id": sid(p.get("seller_id")),
        "details": p.get("details") or {}, "price_per_unit": _money(p.get("price_per_unit_paise")), "price_unit": p.get("price_unit"),
        "price_mode": p.get("price_mode"), "road_distance": p.get("road_distance"), "road_distance_unit": p.get("road_distance_unit"),
        "road_distance_m": p.get("road_distance_m"), "main_road_name": p.get("main_road_name"), "road_access": p.get("road_access"),
        "primary_media_id": sid(p.get("primary_file_id")), "deal_id": sid(p.get("deal_id")), "deal_status": p.get("deal_status"),
        "primary_image_url": f"/api/v1/files/{p['primary_file_id']}" if p.get("primary_file_id") else None,
        "created_at": iso(p.get("created_at")), "updated_at": iso(p.get("updated_at")),
    }


def property_out(p: dict, seller: dict | None = None) -> dict:
    out = property_brief(p)
    out.update({
        "landmark": p.get("landmark"), "address": p.get("address"), "map_url": p.get("map_url"),
        "latitude": p.get("latitude"), "longitude": p.get("longitude"), "area_sqft": p.get("area_sqft"),
        "ownership_type": p.get("ownership_type"), "documentation_status": p.get("documentation_status"),
        "description": p.get("description"), "notes": p.get("notes"),
        "media_count": p.get("media_count", 0), "calc": p.get("calc") or {},
    })
    if seller:
        out["seller"] = {"id": sid(seller["_id"]), "full_name": seller["full_name"], "mobile": seller["mobile"], "seller_ref": seller.get("seller_ref")}
    return out


def seller_brief(s: dict) -> dict:
    return {"id": sid(s["_id"]), "seller_ref": s.get("seller_ref"), "full_name": s["full_name"], "mobile": s["mobile"],
            "status": s.get("status"), "created_at": iso(s.get("created_at")), "updated_at": iso(s.get("updated_at"))}


def seller_out(s: dict) -> dict:
    out = seller_brief(s)
    for k in ("alt_mobile", "address", "preferred_contact_time", "reference_source", "notes"):
        out[k] = s.get(k)
    return out


def requirement_out(r: dict) -> dict:
    return {
        "id": sid(r["_id"]), "is_primary": r.get("is_primary", False), "category": r.get("category"), "state": r.get("state"),
        "district": r.get("district"), "mandal": r.get("mandal"), "village": r.get("village"), "locations": r.get("locations") or [],
        "min_budget": _money(r.get("min_budget_paise")), "max_budget": _money(r.get("max_budget_paise")), "budget_flexible": r.get("budget_flexible", False),
        "min_area": r.get("min_area"), "max_area": r.get("max_area"), "area_unit": r.get("area_unit"), "facing": r.get("facing"),
        "facings": r.get("facings") or ([r["facing"]] if r.get("facing") else []),
        "expected_price_per_unit": _money(r.get("expected_ppu_paise")), "price_unit": r.get("price_unit"),
        "max_road_distance": r.get("max_road_distance"), "road_distance_unit": r.get("road_distance_unit"),
        "details": r.get("details") or {}, "requirements": r.get("requirements"), "created_at": iso(r.get("created_at")),
    }


def buyer_brief(b: dict, req: dict | None = None) -> dict:
    out = {"id": sid(b["_id"]), "buyer_ref": b.get("buyer_ref"), "full_name": b["full_name"], "mobile": b["mobile"], "status": b.get("status"),
           "next_follow_up": iso(b.get("next_follow_up")), "created_at": iso(b.get("created_at")), "updated_at": iso(b.get("updated_at"))}
    if req is not None:
        out["requirement"] = requirement_out(req) if req else None
    return out


def buyer_out(b: dict) -> dict:
    out = buyer_brief(b)
    for k in ("alt_mobile", "current_location", "purpose", "payment_preference", "timeline", "notes"):
        out[k] = b.get(k)
    out["purchases"] = [{"deal_id": sid(x.get("deal_id")), "deal_ref": x.get("deal_ref"), "property_id": sid(x.get("property_id")),
                         "property_ref": x.get("property_ref"), "price": _money(x.get("price_paise")), "sold_at": iso(x.get("sold_at"))}
                        for x in (b.get("purchases") or [])]
    return out


def followup_out(f: dict, now=None) -> dict:
    from app.services.contacts import contact_out
    now = now or utcnow()
    return {"id": sid(f["_id"]), "title": f["title"], "related_type": f.get("related_type"), "related_id": sid(f.get("related_id")),
            "related_name": f.get("related_name"), "related_mobile": f.get("related_mobile"), "related_ref": f.get("related_ref"),
            "followup_type": f.get("followup_type") or "call", "due_at": iso(f["due_at"]), "priority": f.get("priority"), "status": f.get("status"),
            "description": f.get("description"), "overdue": f.get("status") == "pending" and f["due_at"] < now,
            "reminder_enabled": f.get("reminder_enabled", False), "remind_before": f.get("remind_before") or "at_time",
            "reminder_minutes": f.get("reminder_minutes"), "remind_at": iso(f.get("remind_at")), "reminder_state": f.get("reminder_state") or "off",
            "snoozed_until": iso(f.get("snoozed_until")), "notify_in_app": f.get("notify_in_app", True), "notify_push": f.get("notify_push", True),
            "completed_at": iso(f.get("completed_at")), "created_at": iso(f.get("created_at")),
            "related_missing": bool(f.get("related_missing")), "contact": contact_out(f)}


def plan_brief(p: dict) -> dict:
    return {"id": sid(p["_id"]), "plan_ref": p.get("plan_ref"), "title": p["title"], "category": p.get("category"), "status": p["status"],
            "location": p.get("location"), "current_version": p.get("current_version"), "approved_version": p.get("approved_version"),
            "created_at": iso(p.get("created_at")), "updated_at": iso(p.get("updated_at"))}


def version_out(v: dict) -> dict:
    return {"id": sid(v["_id"]), "version": v["version"], "status": v["status"], "filename": v.get("filename"), "content_type": v.get("content_type"),
            "size": v.get("size"), "has_file": bool(v.get("file_id")), "submission_remarks": v.get("submission_remarks"),
            "review_remarks": v.get("review_remarks"), "submitted_at": iso(v.get("submitted_at")), "reviewed_at": iso(v.get("reviewed_at")),
            "locked": v.get("locked", False), "created_at": iso(v.get("created_at"))}
