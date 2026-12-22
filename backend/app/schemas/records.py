from pydantic_core import PydanticCustomError
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import EmailStr, Field, StringConstraints, field_validator

from app.models import constants as C
from app.schemas.common import AreaUnit, Category, Dec, Facing, Long, Medium, Mobile, Money, Name, OptMobile, Short, Strict, choice

Detail = str | int | float | bool | None


class SellerIn(Strict):
    full_name: Name
    mobile: Mobile
    alt_mobile: OptMobile = None
    address: Medium | None = None
    preferred_contact_time: Short | None = None
    reference_source: Short | None = None
    notes: Long | None = None
    status: choice(C.SELLER_STATUSES) = "new"



class NewSellerIn(Strict):
    """Quick seller entry from the property form; reused when the agent already has a seller with this mobile."""
    full_name: Name
    mobile: Mobile


class PropertyIn(Strict):
    seller_id: Annotated[str, StringConstraints(min_length=24, max_length=24)] | None = None
    new_seller: NewSellerIn | None = None
    is_draft: bool = False
    title: Annotated[str, StringConstraints(max_length=150, strip_whitespace=True)] | None = None
    category: Category
    area_basis: Literal["estimated", "verified"] = "estimated"
    state: Short | None = None
    district: Short | None = None
    mandal: Short | None = None
    village: Short | None = None
    landmark: Short | None = None
    address: Medium | None = None
    map_url: Annotated[str, StringConstraints(max_length=500)] | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    total_area: Dec = None
    area_unit: AreaUnit = None
    facing: Facing = None
    road_facings: list[Facing] = Field(default_factory=list, max_length=9)
    road_distance: Dec = None  # 0 allowed: directly on the main road
    road_distance_unit: choice(C.DISTANCE_UNITS) = None
    main_road_name: Short | None = None
    road_access: choice(C.ROAD_ACCESS) = None
    price_mode: Literal["total", "per_unit"] = "total"
    total_price: Money = None
    price_per_unit: Money = None
    price_unit: AreaUnit = None
    negotiable: bool = False
    ownership_type: choice(C.OWNERSHIP_TYPES) = None
    documentation_status: choice(C.DOC_STATUSES) = None
    description: Long | None = None
    status: choice(C.PROPERTY_STATUSES) = "available"
    notes: Long | None = None
    details: dict[str, Detail] = Field(default_factory=dict)

    @field_validator("category")
    @classmethod
    def _cat(cls, v):
        if not v:
            raise PydanticCustomError("category_required", "Property category is required")
        return v

    @field_validator("seller_id", "title", mode="before")
    @classmethod
    def _blank_str(cls, v):
        return v or None

    @field_validator("map_url")
    @classmethod
    def _url(cls, v):
        if not v:
            return None
        if not v.lower().startswith(("https://", "http://")):
            raise PydanticCustomError("invalid_map_url", "Map URL must start with https://")
        return v


class RequirementIn(Strict):
    category: Category = None
    state: Short | None = None
    district: Short | None = None
    mandal: Short | None = None
    village: Short | None = None
    locations: list[Annotated[str, StringConstraints(max_length=80)]] = Field(default_factory=list, max_length=15)
    min_budget: Money = None
    max_budget: Money = None
    budget_flexible: bool = False
    min_area: Dec = None
    max_area: Dec = None
    area_unit: AreaUnit = None
    facing: Facing = None
    facings: list[Facing] = Field(default_factory=list, max_length=9)
    expected_price_per_unit: Money = None
    price_unit: AreaUnit = None
    max_road_distance: Dec = None
    road_distance_unit: choice(C.DISTANCE_UNITS) = None
    details: dict[str, Detail] = Field(default_factory=dict)
    requirements: Long | None = None


class BuyerIn(Strict):
    full_name: Name
    mobile: Mobile
    alt_mobile: OptMobile = None
    current_location: Short | None = None
    purpose: choice(C.PURPOSES) = None
    payment_preference: choice(C.PAYMENT_PREFS) = None
    timeline: choice(C.TIMELINES) = None
    notes: Long | None = None
    next_follow_up: datetime | date | None = None
    status: choice(C.BUYER_STATUSES) = "new"
    requirement: RequirementIn = Field(default_factory=RequirementIn)

    @field_validator("next_follow_up", mode="before")
    @classmethod
    def _blank(cls, v):
        return v or None


class FollowUpIn(Strict):
    title: Annotated[str, StringConstraints(min_length=2, max_length=150)]
    related_type: Literal["buyer", "seller", "property", "none"] = "none"  # "none" = General
    related_id: Annotated[str, StringConstraints(max_length=24)] | None = None
    followup_type: choice(C.FOLLOWUP_TYPES) = "call"
    due_at: datetime
    description: Long | None = None
    priority: choice(C.FOLLOWUP_PRIORITIES) = "medium"
    status: choice(C.FOLLOWUP_STATUSES) | None = None  # new follow-ups are always Pending
    reminder_enabled: bool = True
    remind_before: choice(C.REMINDER_CHOICES) = "15m"
    reminder_minutes: Annotated[int, Field(ge=0, le=43200)] | None = None  # custom: minutes before (up to 30 days)
    notify_in_app: bool = True
    notify_push: bool = True

    @field_validator("due_at")
    @classmethod
    def _aware(cls, v: datetime):
        from datetime import timezone
        return (v if v.tzinfo else v.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).replace(microsecond=0)


class PlanIn(Strict):
    title: Annotated[str, StringConstraints(min_length=3, max_length=150)]
    category: choice(C.PLAN_CATEGORIES)
    location: Short | None = None
    description: Long | None = None
    property_id: Annotated[str, StringConstraints(max_length=24)] | None = None
    submission_remarks: Medium | None = None

    @field_validator("category")
    @classmethod
    def _cat(cls, v):
        if not v:
            raise PydanticCustomError("category_required", "Document category is required")
        return v
