"""Schemas for GPS positions and the live fleet map (Phase 10)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.common import GpsSource, TripStatus
from app.schemas.assignments import BusBriefResponse


class GpsTripBrief(BaseModel):
    """Compact trip context for a position row."""

    id: int
    route_name: str
    status: TripStatus


class GpsPositionResponse(BaseModel):
    id: int
    bus_id: int
    trip_id: int | None = None
    latitude: float
    longitude: float
    recorded_at: datetime
    source: GpsSource
    accuracy: float | None = None
    bus: BusBriefResponse
    trip: GpsTripBrief | None = None


class GpsPositionCreate(BaseModel):
    """A single reported position. Hardware auth arrives in a later phase."""

    model_config = ConfigDict(extra="forbid")

    bus_id: int = Field(gt=0)
    trip_id: int | None = Field(default=None, gt=0)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)
    recorded_at: datetime | None = None
    source: GpsSource = GpsSource.MANUAL


class GpsPositionListResponse(BaseModel):
    items: list[GpsPositionResponse]
    total: int
    limit: int
    offset: int


class GpsLatestResponse(BaseModel):
    """Latest position per visible bus, ordered most recently seen first."""

    items: list[GpsPositionResponse]
    count: int
