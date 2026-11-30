"""Schemas for trip scheduling and lifecycle management (Phase 7)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import PersonStatus, TripStatus, TripType
from app.schemas.assignments import BusBriefResponse, RouteBriefResponse


class DriverBriefResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    driver_code: str
    name: str
    status: PersonStatus


class TripResponse(BaseModel):
    id: int
    route_id: int
    bus_id: int
    driver_id: int
    trip_type: TripType
    scheduled_start: datetime
    actual_start: datetime | None = None
    actual_end: datetime | None = None
    status: TripStatus
    created_at: datetime
    route: RouteBriefResponse
    bus: BusBriefResponse
    driver: DriverBriefResponse


class TripCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    route_id: int = Field(gt=0)
    bus_id: int = Field(gt=0)
    driver_id: int = Field(gt=0)
    trip_type: TripType = TripType.MORNING
    scheduled_start: datetime


class TripUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    route_id: int | None = Field(default=None, gt=0)
    bus_id: int | None = Field(default=None, gt=0)
    driver_id: int | None = Field(default=None, gt=0)
    trip_type: TripType | None = None
    scheduled_start: datetime | None = None


class TripListResponse(BaseModel):
    items: list[TripResponse]
    total: int
    limit: int
    offset: int
