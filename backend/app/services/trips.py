"""Flatten trip relationships into API responses."""

from app.models.trip import Trip
from app.schemas.trips import DriverBriefResponse, TripResponse
from app.schemas.assignments import BusBriefResponse, RouteBriefResponse


def trip_to_response(trip: Trip) -> TripResponse:
    return TripResponse(
        id=trip.id,
        route_id=trip.route_id,
        bus_id=trip.bus_id,
        driver_id=trip.driver_id,
        trip_type=trip.trip_type,
        scheduled_start=trip.scheduled_start,
        actual_start=trip.actual_start,
        actual_end=trip.actual_end,
        status=trip.status,
        created_at=trip.created_at,
        route=RouteBriefResponse.model_validate(trip.route),
        bus=BusBriefResponse.model_validate(trip.bus),
        driver=DriverBriefResponse(
            id=trip.driver.id,
            driver_code=trip.driver.driver_code,
            name=trip.driver.user.username if trip.driver.user is not None else "",
            status=trip.driver.status,
        ),
    )
