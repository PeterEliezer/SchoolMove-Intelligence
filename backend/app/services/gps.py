"""Flatten GPS relationships into API responses and validate timestamps."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.models.events import GpsPosition
from app.schemas.assignments import BusBriefResponse
from app.schemas.gps import GpsPositionResponse, GpsTripBrief

MAX_CLOCK_SKEW = timedelta(minutes=5)


def utc_naive(value: datetime) -> datetime:
    """Normalise to the naive UTC datetimes stored by the database."""
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def normalise_recorded_at(recorded_at: datetime | None) -> datetime:
    """Default to now and reject timestamps that are clearly in the future."""
    value = utc_naive(recorded_at) if recorded_at is not None else utc_naive(
        datetime.now(timezone.utc)
    )
    if value > utc_naive(datetime.now(timezone.utc)) + MAX_CLOCK_SKEW:
        raise HTTPException(status_code=422, detail="recorded_at must not be in the future")
    return value


def position_to_response(position: GpsPosition) -> GpsPositionResponse:
    trip = position.trip
    return GpsPositionResponse(
        id=position.id,
        bus_id=position.bus_id,
        trip_id=position.trip_id,
        latitude=position.latitude,
        longitude=position.longitude,
        recorded_at=position.recorded_at,
        source=position.source,
        accuracy=position.accuracy,
        bus=BusBriefResponse.model_validate(position.bus),
        trip=(
            GpsTripBrief(
                id=trip.id,
                route_name=trip.route.name if trip.route is not None else "",
                status=trip.status,
            )
            if trip is not None
            else None
        ),
    )
