"""Domain constants. Served to the frontend through /api/v1/meta so both sides share one definition."""

AGENT_STATUSES = ["pending", "under_review", "correction_required", "approved", "rejected", "suspended"]

PROPERTY_CATEGORIES = {
    "open_plot": "Open Plot",
    "agricultural_land": "Agricultural Land",
    "apartment": "Apartment Sale",
    "commercial_building": "Commercial Building",
    "house_villa": "House / Villa",
}

# Permanent, category-based property ID prefixes (e.g. OP-0001)
PROPERTY_REF_PREFIX = {"open_plot": "OP", "agricultural_land": "AL", "apartment": "APT", "commercial_building": "CB", "house_villa": "HV"}

# Earlier category ids, remapped once by the database initializer
LEGACY_CATEGORY_MAP = {"residential_land": "open_plot", "independent_house": "house_villa", "villa": "house_villa", "farmhouse": "house_villa",
                       "commercial": "commercial_building", "warehouse": "commercial_building", "industrial_land": "agricultural_land",
                       "other": "agricultural_land"}
RENTAL_PERIODS = {"monthly": "Monthly", "yearly": "Yearly"}
APARTMENT_CONDITIONS = {"new": "New", "old": "Old"}

PROPERTY_STATUSES = {"available": "Available", "scheduled": "Scheduled", "pending_sale": "Pending Sale", "under_negotiation": "Under Negotiation",
                     "on_hold": "On Hold", "sold": "Sold Out", "withdrawn": "Withdrawn"}
# Set only through a deal (Sell / Deals & Reminders), never from the property form
DEAL_MANAGED_STATUSES = ("scheduled", "pending_sale", "sold")
DEAL_STATUSES = {"scheduled": "Scheduled", "in_progress": "In Progress", "pending": "Pending", "closed": "Closed", "cancelled": "Cancelled"}
DEAL_OPEN_STATUSES = ("scheduled", "in_progress", "pending")  # an open deal blocks any other sale of the property
SALE_TYPES = {"immediate": "Immediate Sale", "scheduled": "Scheduled Sale"}
DEAL_PROPERTY_STATUS = {"scheduled": "scheduled", "in_progress": "under_negotiation", "pending": "pending_sale", "closed": "sold"}
DEAL_REMINDER_STAGES = {"week": 7 * 24 * 60, "day": 24 * 60, "at_time": 0}  # minutes before the scheduled sale
SELLER_STATUSES = {"new": "New", "active": "Active", "negotiating": "Negotiating", "deal_closed": "Deal Closed", "inactive": "Inactive"}
BUYER_STATUSES = {"new": "New", "active": "Active", "contacted": "Contacted", "property_suggested": "Property Suggested",
                  "site_visit_scheduled": "Site Visit Scheduled", "under_negotiation": "Under Negotiation", "purchased": "Purchased", "inactive": "Inactive"}
AREA_UNITS = {"acre": "Acres", "cent": "Cents", "sq_yard": "Sq. Yards", "sq_ft": "Sq. Feet", "sq_m": "Sq. Metres", "gunta": "Guntas", "hectare": "Hectares"}
FACINGS = {"east": "East", "west": "West", "north": "North", "south": "South", "north_east": "North-East", "north_west": "North-West",
           "south_east": "South-East", "south_west": "South-West", "not_specified": "Not Specified", "any": "Any Facing"}
# The eight compass directions (stable ids). "not_specified" is for properties, "any" for buyer preferences.
DIRECTIONS = ["east", "west", "north", "south", "north_east", "north_west", "south_east", "south_west"]
OWNERSHIP_TYPES = {"freehold": "Freehold", "leasehold": "Leasehold", "joint": "Joint Ownership", "power_of_attorney": "Power of Attorney", "inherited": "Inherited", "other": "Other"}
DOC_STATUSES = {"clear": "Clear Title", "pending": "Documents Pending", "under_verification": "Under Verification", "disputed": "Disputed", "unknown": "Unknown"}
PLAN_CATEGORIES = {
    "agricultural_plan": "Agricultural Land Plan", "residential_layout": "Residential Layout", "survey_sketch": "Survey Sketch",
    "floor_plan": "Apartment Floor Plan", "building_plan": "Building Plan", "site_plan": "Site Plan",
    "approval_document": "Approval Document", "brochure": "Property Brochure", "other": "Other Document",
}
PLAN_STATUSES = {"draft": "Draft", "in_process": "In Process", "under_review": "Under Review", "approved": "Approved", "rejected": "Rejected", "resubmission": "Resubmission"}
FOLLOWUP_PRIORITIES = {"low": "Low", "medium": "Medium", "high": "High", "urgent": "Urgent"}
FOLLOWUP_TYPES = {"call": "Phone Call", "site_visit": "Property Visit", "meeting": "Meeting", "negotiation": "Negotiation",
                  "payment": "Payment", "documents": "Document Collection", "other": "Other"}
# Reminder offsets before the follow-up time, in minutes ("custom" uses the follow-up's own reminder_minutes)
REMINDER_OFFSETS = {"at_time": 0, "5m": 5, "15m": 15, "30m": 30, "1h": 60, "1d": 1440}
REMINDER_CHOICES = {"at_time": "At scheduled time", "5m": "5 minutes before", "15m": "15 minutes before", "30m": "30 minutes before",
                    "1h": "1 hour before", "1d": "1 day before", "custom": "Custom"}
SNOOZE_MINUTES = (5, 10, 15, 30)
FOLLOWUP_STATUSES = {"pending": "Pending", "completed": "Completed", "cancelled": "Cancelled"}
PURPOSES = {"self_use": "Self Use", "investment": "Investment", "business": "Business", "agriculture": "Agriculture", "other": "Other"}
PAYMENT_PREFS = {"full_payment": "Full Payment", "bank_loan": "Bank Loan", "part_loan": "Part Loan", "installments": "Installments", "undecided": "Undecided"}
TIMELINES = {"immediate": "Immediate", "1_3_months": "1–3 Months", "3_6_months": "3–6 Months", "6_12_months": "6–12 Months", "flexible": "Flexible"}

_YN = ["yes", "no"]


def option_id(label: str) -> str:
    """Stable identifier for a select option, e.g. "Car (2+)" -> "car_2plus". Labels are translated on the frontend."""
    import re
    s = label.lower().replace("+", "plus")
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")


# Category-specific property fields: key -> label (English fallback), type and option identifiers.
# type: text | longtext | number | select | facing. "dims" are the four directional dimensions in feet.
_F = lambda label, typ="text", options=None, **kw: {"label": label, "type": typ, **({"options": [option_id(o) for o in options]} if options else {}), **kw}  # noqa: E731

_DIMS = {"dim_east": _F("East (ft)", "number"), "dim_west": _F("West (ft)", "number"),
         "dim_north": _F("North (ft)", "number"), "dim_south": _F("South (ft)", "number"),
         # optional: the unit the agent typed the sides in; the four sides are always stored in feet
         "dim_unit": _F("Dimension Unit", "select", ["ft", "yd", "m"])}

PROPERTY_FIELDS = {
    "open_plot": {"venture_name": _F("Venture Name"), "plot_number": _F("Plot Number"), **_DIMS},
    "agricultural_land": {"acres": _F("Acres", "number"), "cents": _F("Cents", "number"), **_DIMS},
    "apartment": {
        "apartment_condition": _F("Old / New Apartment", "select", ["New", "Old"]),
        "apartment_name": _F("Apartment Name"), "flat_number": _F("Flat Number"),
        "bhk": _F("BHK", "select", ["1 RK", "1 BHK", "2 BHK", "3 BHK", "4 BHK", "5+ BHK"]),
        "floor_number": _F("Floor Number", "number"), "entrance_facing": _F("Main Entrance Facing", "facing"), "plot_area_sq_yards": _F("Plot Area (sq yd)", "number"),
        "common_area_percent": _F("Common Area (%)", "number", max=100), "uds_sq_yards": _F("UDS (sq yd)", "number"),
        "negotiation_notes": _F("Negotiation Notes", "longtext"),
    },
    "commercial_building": {
        "building_name": _F("Building Name"), "floors": _F("Number of Floors", "number", max=200), **_DIMS,
        "building_facing": _F("Building Facing", "facing"), "floor_areas": _F("Floor Areas (sq ft)", "numlist"), "building_age": _F("Building Age (years)", "number", max=300),
        "rental_amount": _F("Rental Amount (₹)", "number"), "rental_period": _F("Rental Period", "select", ["Monthly", "Yearly"]),
    },
    "house_villa": {"house_name": _F("House / Villa Name"), "door_number": _F("Door Number"), "entrance_facing": _F("Main Entrance Facing", "facing"),
                    "built_up_sft": _F("Built-up Area (sq ft)", "number"), **_DIMS},
}

# Fields that must be filled before a property can leave draft (top-level keys or details.<key>).
# "area" is the category's area (house: land estimate or built-up area); "road_facings" needs at least one choice.
REQUIRED_TO_PUBLISH = {
    "open_plot": ["title", "details.venture_name", "details.plot_number", "area", "price_per_unit", "road_facings"],
    "agricultural_land": ["title", "area", "total_price", "road_facings"],
    "apartment": ["title", "details.apartment_name", "area", "total_price", "details.entrance_facing"],
    "commercial_building": ["title", "details.building_name", "area", "total_price", "road_facings"],
    "house_villa": ["title", "details.house_name", "area", "total_price", "road_facings"],
}
# Distance from the main road: unit -> metres
DISTANCE_UNITS = {"ft": "Feet", "m": "Metres", "km": "Kilometres"}
METRES_PER = {"ft": 0.3048, "m": 1, "km": 1000}
ROAD_ACCESS = {"direct": "Direct Road Access", "interior": "Interior Property"}


def meta() -> dict:
    return {
        "property_categories": PROPERTY_CATEGORIES, "property_statuses": PROPERTY_STATUSES, "seller_statuses": SELLER_STATUSES,
        "buyer_statuses": BUYER_STATUSES, "area_units": AREA_UNITS, "facings": FACINGS, "directions": DIRECTIONS, "ownership_types": OWNERSHIP_TYPES,
        "documentation_statuses": DOC_STATUSES, "plan_categories": PLAN_CATEGORIES, "plan_statuses": PLAN_STATUSES,
        "followup_priorities": FOLLOWUP_PRIORITIES, "followup_types": FOLLOWUP_TYPES, "reminder_choices": REMINDER_CHOICES, "followup_statuses": FOLLOWUP_STATUSES, "purposes": PURPOSES,
        "payment_preferences": PAYMENT_PREFS, "timelines": TIMELINES, "property_fields": PROPERTY_FIELDS,
        "rental_periods": RENTAL_PERIODS, "distance_units": DISTANCE_UNITS, "road_access": ROAD_ACCESS, "apartment_conditions": APARTMENT_CONDITIONS, "property_ref_prefix": PROPERTY_REF_PREFIX,
        "deal_statuses": DEAL_STATUSES, "sale_types": SALE_TYPES,
    }
