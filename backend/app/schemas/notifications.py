"""Schemas for the guardian notification inbox (Phase 11)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import DeliveryStatus, NotificationType, TripStatus
from app.schemas.assignments import StudentBriefResponse


class GuardianBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    email: str | None = None


class NotificationTripBrief(BaseModel):
    id: int
    route_name: str
    bus_registration_number: str
    status: TripStatus


class NotificationResponse(BaseModel):
    id: int
    guardian_id: int
    student_id: int
    trip_id: int | None = None
    notification_type: NotificationType
    message: str
    created_at: datetime
    delivery_status: DeliveryStatus
    read_at: datetime | None = None
    guardian: GuardianBriefResponse
    student: StudentBriefResponse
    trip: NotificationTripBrief | None = None


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    limit: int
    offset: int
    unread: int


class NotificationCreate(BaseModel):
    """Administrator-authored message for every guardian linked to a student."""

    model_config = ConfigDict(extra="forbid")

    student_id: int = Field(gt=0)
    notification_type: NotificationType = NotificationType.INCIDENT
    message: str = Field(min_length=3, max_length=1000)
    trip_id: int | None = Field(default=None, gt=0)


class NotificationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    read: bool


class NotificationReadAllResponse(BaseModel):
    updated: int
