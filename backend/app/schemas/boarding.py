"""Schemas for boarding and exiting events (Phase 9)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import EventStatus, EventType, TripStatus, VerificationMethod
from app.schemas.assignments import StopBriefResponse, StudentBriefResponse
from app.schemas.trips import TripResponse


class BoardingTripBrief(BaseModel):
    """Compact trip context for an event row."""

    id: int
    route_name: str
    bus_registration_number: str
    scheduled_start: datetime
    status: TripStatus


class BoardingEventResponse(BaseModel):
    id: int
    student_id: int
    trip_id: int
    bus_id: int
    event_type: EventType
    event_timestamp: datetime
    latitude: float | None = None
    longitude: float | None = None
    verification_method: VerificationMethod
    device_id: str | None = None
    status: EventStatus
    student: StudentBriefResponse
    trip: BoardingTripBrief


class BoardingEventCreate(BaseModel):
    """Manual or fingerprint-verified event; the trip supplies the bus."""

    model_config = ConfigDict(extra="forbid")

    student_id: int = Field(gt=0)
    trip_id: int = Field(gt=0)
    verification_method: VerificationMethod = VerificationMethod.MANUAL
    device_id: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class BoardingEventUpdate(BaseModel):
    """Corrections keep the original student, trip and event type immutable."""

    model_config = ConfigDict(extra="forbid")

    verification_method: VerificationMethod | None = None
    device_id: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    status: EventStatus | None = None


class BoardingEventListResponse(BaseModel):
    items: list[BoardingEventResponse]
    total: int
    limit: int
    offset: int


class PassengerManifestEntry(BaseModel):
    student: StudentBriefResponse
    assignment_id: int
    pickup_stop: StopBriefResponse | None = None
    dropoff_stop: StopBriefResponse | None = None
    boarding: BoardingEventResponse | None = None
    exiting: BoardingEventResponse | None = None
    state: Literal["pending", "boarded", "exited"]


class PassengerManifestResponse(BaseModel):
    trip: TripResponse
    items: list[PassengerManifestEntry]
    expected: int
    boarded: int
    exited: int
