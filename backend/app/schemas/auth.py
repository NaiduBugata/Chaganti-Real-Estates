from pydantic_core import PydanticCustomError
from typing import Annotated

from pydantic import EmailStr, Field, StringConstraints, model_validator

from app.schemas.common import Mobile, Name, OptMobile, Password, Short, Medium, Strict, StrongPassword


class ApplicationFields(Strict):
    full_name: Name
    state: Annotated[str, StringConstraints(min_length=2, max_length=80)]
    district: Annotated[str, StringConstraints(min_length=2, max_length=80)]
    city: Annotated[str, StringConstraints(min_length=2, max_length=80)]
    agency_name: Short | None = None
    office_address: Medium | None = None
    alt_mobile: OptMobile = None
    years_experience: int | None = Field(default=None, ge=0, le=70)
    rera_number: Short | None = None


class RegisterIn(ApplicationFields):
    mobile: Mobile
    email: EmailStr
    password: StrongPassword
    confirm_password: Password
    accept_terms: bool

    @model_validator(mode="after")
    def _check(self):
        if self.password != self.confirm_password:
            raise PydanticCustomError("passwords_mismatch", "Passwords do not match")
        if not self.accept_terms:
            raise PydanticCustomError("terms_required", "You must accept the terms and privacy policy")
        return self


class ApplicationUpdateIn(ApplicationFields):
    """Correction / resubmission of a registration application (identity login fields excluded)."""


class LoginIn(Strict):
    identifier: Annotated[str, StringConstraints(min_length=3, max_length=254)]
    password: Annotated[str, StringConstraints(min_length=1, max_length=128, strip_whitespace=False)]


class AdminLoginIn(Strict):
    email: EmailStr
    password: Annotated[str, StringConstraints(min_length=1, max_length=128, strip_whitespace=False)]


class PasswordChangeIn(Strict):
    # Optional since Settings v2: without it the session must have signed in or re-confirmed the password recently
    # (see auth_service.require_recent_auth). Older clients still send it and are checked as before.
    current_password: Annotated[str, StringConstraints(min_length=1, max_length=128, strip_whitespace=False)] | None = None
    new_password: StrongPassword
    confirm_password: Password

    @model_validator(mode="after")
    def _check(self):
        if self.new_password != self.confirm_password:
            raise PydanticCustomError("passwords_mismatch", "Passwords do not match")
        return self


class RecoveryRequestIn(Strict):
    identifier: Annotated[str, StringConstraints(min_length=3, max_length=254)]
    message: Medium | None = None


class RecoveryCompleteIn(Strict):
    identifier: Annotated[str, StringConstraints(min_length=3, max_length=254)]
    code: Annotated[str, StringConstraints(min_length=6, max_length=40)]
    new_password: StrongPassword
    confirm_password: Password

    @model_validator(mode="after")
    def _check(self):
        if self.new_password != self.confirm_password:
            raise PydanticCustomError("passwords_mismatch", "Passwords do not match")
        return self


class ReauthIn(Strict):
    """Re-confirm the current password before a sensitive action (password change, account deletion)."""
    password: Annotated[str, StringConstraints(min_length=1, max_length=128, strip_whitespace=False)]


class DeleteAccountIn(Strict):
    confirm: Annotated[str, StringConstraints(min_length=1, max_length=20)]
