"""Schemas for the safety centre and incident reporting (Phase 12)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import IncidentStatus, IncidentType, TripStatus
from app.schemas.assignments import BusBriefResponse
from app.schemas.trips import DriverBriefResponse


class IncidentTripBrief(BaseModel):
    id: int
    route_name: str
    bus_registration_number: str
    scheduled_start: datetime
    status: TripStatus


class IncidentResponse(BaseModel):
    id: int
    trip_id: int | None = None
    bus_id: int | None = None
    driver_id: int | None = None
    incident_type: IncidentType
    description: str
    latitude: float | None = None
    longitude: float | None = None
    reported_at: datetime
    status: IncidentStatus
    trip: IncidentTripBrief | None = None
    bus: BusBriefResponse | None = None
    driver: DriverBriefResponse | None = None


class IncidentCreate(BaseModel):
    """Drivers may report their own trip/bus; administrators may report anything."""

    model_config = ConfigDict(extra="forbid")

    trip_id: int | None = Field(default=None, gt=0)
    bus_id: int | None = Field(default=None, gt=0)
    incident_type: IncidentType
    description: str = Field(min_length=5, max_length=2000)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class IncidentUpdate(BaseModel):
    """Administrators triage incidents; the reporter and vehicle stay immutable."""

    model_config = ConfigDict(extra="forbid")

    status: IncidentStatus | None = None
    description: str | None = Field(default=None, min_length=5, max_length=2000)


class IncidentListResponse(BaseModel):
    items: list[IncidentResponse]
    total: int
    limit: int
    offset: int
