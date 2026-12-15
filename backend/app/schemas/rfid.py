"""Schemas for RFID card enrolment.

A card is identified only by its normalised UID. The backend never receives a
card secret, a fingerprint image or biometric template.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.common import EnrollmentStatus
from app.schemas.assignments import StudentBriefResponse


def normalise_uid(value: str) -> str:
    """Uppercase a UID and remove separators so scans always compare equal."""
    cleaned = "".join(ch for ch in value.strip().upper() if ch not in " :-_")
    if not cleaned:
        raise ValueError("rfid_uid cannot be blank")
    if len(cleaned) < 4 or len(cleaned) > 32:
        raise ValueError("rfid_uid must contain between 4 and 32 hexadecimal characters")
    if any(ch not in "0123456789ABCDEF" for ch in cleaned):
        raise ValueError("rfid_uid must contain only hexadecimal characters (0-9, A-F)")
    return cleaned


class RfidCardResponse(BaseModel):
    id: int
    student_id: int
    uid: str
    label: str | None = None
    status: EnrollmentStatus
    assigned_at: datetime | None = None
    disabled_at: datetime | None = None
    student: StudentBriefResponse


class RfidCardCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: int = Field(gt=0)
    uid: str = Field(min_length=4, max_length=32)
    label: str | None = Field(default=None, max_length=100)
    status: EnrollmentStatus = EnrollmentStatus.ENROLLED

    @field_validator("uid", mode="before")
    @classmethod
    def normalise_card_uid(cls, value: str) -> str:
        return normalise_uid(value) if isinstance(value, str) else value

    @field_validator("label", mode="before")
    @classmethod
    def normalise_label(cls, value: str | None) -> str | None:
        cleaned = value.strip() if isinstance(value, str) else None
        return cleaned or None


class RfidCardUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    uid: str | None = Field(default=None, min_length=4, max_length=32)
    label: str | None = Field(default=None, max_length=100)
    status: EnrollmentStatus | None = None

    @field_validator("uid", mode="before")
    @classmethod
    def normalise_card_uid(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalise_uid(value)

    @field_validator("label", mode="before")
    @classmethod
    def normalise_label(cls, value: str | None) -> str | None:
        cleaned = value.strip() if isinstance(value, str) else None
        return cleaned or None


class RfidCardListResponse(BaseModel):
    items: list[RfidCardResponse]
    total: int
    limit: int
    offset: int
