"""Current contact details for follow-ups linked to a buyer or seller.

A follow-up stores the buyer/seller record id (related_type + related_id). The name and mobile shown next to it, and
used by Call Now, are always read again from the agent's own buyer/seller record, so an edited number is used at once
and a deleted record never exposes stale details. Lookups are scoped to the agent (AgentRepo)."""
import re

from app.repositories.owned import AgentRepo

CONTACT_TYPES = ("buyer", "seller")


def callable_number(raw) -> str | None:
    """E.164-style number for a tel: link, or None. 10-digit Indian numbers get +91; a stored +<country> number is kept."""
    s = str(raw or "").strip()
    digits = re.sub(r"\D", "", s)
    if s.startswith("+") and 8 <= len(digits) <= 15:
        return "+" + digits
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return "+91" + digits if re.fullmatch(r"[6-9]\d{9}", digits) else None


async def refresh_contacts(repo: AgentRepo, followups: list[dict]) -> list[dict]:
    """Overwrites related_name / related_mobile / related_ref of buyer- and seller-linked follow-ups with the current record
    (in place) and marks related_missing when the record no longer exists. Two queries at most."""
    want = {t: {f["related_id"] for f in followups if f.get("related_type") == t and f.get("related_id")} for t in CONTACT_TYPES}
    found = {}
    for t, ids in want.items():
        if not ids:
            continue
        col, ref = (repo.buyers, "buyer_ref") if t == "buyer" else (repo.sellers, "seller_ref")
        for d in await col.find({"_id": {"$in": list(ids)}}, limit=len(ids), projection={"full_name": 1, "mobile": 1, ref: 1}):
            found[(t, d["_id"])] = {"related_name": d.get("full_name"), "related_mobile": d.get("mobile"), "related_ref": d.get(ref)}
    for f in followups:
        t = f.get("related_type")
        if t in CONTACT_TYPES and f.get("related_id"):
            cur = found.get((t, f["related_id"]))
            if cur:
                f.update(cur, related_missing=False)
            else:
                f.update(related_name=None, related_mobile=None, related_ref=None, related_missing=True)
    return followups


def contact_out(f: dict) -> dict | None:
    """Call Now data for a buyer/seller follow-up (after refresh_contacts), or a contact typed in by hand ("other")."""
    if f.get("related_type") == "other" and f.get("related_mobile"):
        return {"type": "other", "id": None, "name": f.get("related_name"), "ref": None, "mobile": f.get("related_mobile"),
                "tel": callable_number(f.get("related_mobile")), "missing": False}
    if f.get("related_type") not in CONTACT_TYPES or not f.get("related_id"):
        return None
    return {"type": f["related_type"], "id": str(f["related_id"]), "name": f.get("related_name"), "ref": f.get("related_ref"),
            "mobile": f.get("related_mobile"), "tel": callable_number(f.get("related_mobile")), "missing": bool(f.get("related_missing"))}
