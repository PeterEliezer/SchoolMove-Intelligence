"""Schemas for fingerprint template enrolment (Phase 8)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.common import EnrollmentStatus
from app.schemas.assignments import StudentBriefResponse


class FingerprintEnrollmentResponse(BaseModel):
    """Sensor template metadata only — raw fingerprint images are never stored."""

    id: int
    student_id: int
    sensor_template_id: str
    sensor_device_id: str | None = None
    status: EnrollmentStatus
    enrolled_at: datetime | None = None
    disabled_at: datetime | None = None
    student: StudentBriefResponse


class FingerprintEnrollmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: int = Field(gt=0)
    sensor_template_id: str = Field(min_length=1, max_length=100)
    sensor_device_id: str | None = Field(default=None, max_length=100)
    status: EnrollmentStatus = EnrollmentStatus.PENDING

    @field_validator("sensor_template_id")
    @classmethod
    def normalise_template_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("sensor_template_id cannot be blank")
        return cleaned

    @field_validator("sensor_device_id")
    @classmethod
    def normalise_device_id(cls, value: str | None) -> str | None:
        cleaned = value.strip() if isinstance(value, str) else None
        return cleaned or None


class FingerprintEnrollmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sensor_template_id: str | None = Field(default=None, min_length=1, max_length=100)
    sensor_device_id: str | None = Field(default=None, max_length=100)
    status: EnrollmentStatus | None = None

    @field_validator("sensor_template_id")
    @classmethod
    def normalise_template_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("sensor_template_id cannot be blank")
        return cleaned

    @field_validator("sensor_device_id")
    @classmethod
    def normalise_device_id(cls, value: str | None) -> str | None:
        cleaned = value.strip() if isinstance(value, str) else None
        return cleaned or None


class FingerprintEnrollmentListResponse(BaseModel):
    items: list[FingerprintEnrollmentResponse]
    total: int
    limit: int
    offset: int
