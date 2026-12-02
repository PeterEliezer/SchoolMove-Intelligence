"""Flatten GPS relationships into API responses."""

from app.models.events import GpsPosition
from app.schemas.assignments import BusBriefResponse
from app.schemas.gps import GpsPositionResponse, GpsTripBrief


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
