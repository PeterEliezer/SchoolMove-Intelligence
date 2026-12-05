"""Schemas for end-of-trip bus inspections (Phase 12)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import TripStatus
from app.schemas.trips import DriverBriefResponse


class InspectionTripBrief(BaseModel):
    id: int
    route_name: str
    bus_registration_number: str
    scheduled_start: datetime
    status: TripStatus


class InspectionResponse(BaseModel):
    id: int
    trip_id: int
    driver_id: int
    passenger_reconciled: bool
    bus_physically_inspected: bool
    discrepancy_reported: bool
    notes: str | None = None
    completed_at: datetime | None = None
    trip: InspectionTripBrief
    driver: DriverBriefResponse


class InspectionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    passenger_reconciled: bool = False
    bus_physically_inspected: bool = False
    discrepancy_reported: bool = False
    notes: str | None = Field(default=None, max_length=2000)


class InspectionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    passenger_reconciled: bool | None = None
    bus_physically_inspected: bool | None = None
    discrepancy_reported: bool | None = None
    notes: str | None = Field(default=None, max_length=2000)


class InspectionListResponse(BaseModel):
    items: list[InspectionResponse]
    total: int
    limit: int
    offset: int
