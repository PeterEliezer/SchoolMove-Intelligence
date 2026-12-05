"""Flatten safety incident relationships into API responses."""

from app.models.safety import Incident
from app.schemas.assignments import BusBriefResponse
from app.schemas.incidents import IncidentResponse, IncidentTripBrief
from app.schemas.trips import DriverBriefResponse


def incident_to_response(incident: Incident) -> IncidentResponse:
    trip = incident.trip
    driver = incident.driver
    return IncidentResponse(
        id=incident.id,
        trip_id=incident.trip_id,
        bus_id=incident.bus_id,
        driver_id=incident.driver_id,
        incident_type=incident.incident_type,
        description=incident.description,
        latitude=incident.latitude,
        longitude=incident.longitude,
        reported_at=incident.reported_at,
        status=incident.status,
        trip=(
            IncidentTripBrief(
                id=trip.id,
                route_name=trip.route.name if trip.route is not None else "",
                bus_registration_number=(
                    trip.bus.registration_number if trip.bus is not None else ""
                ),
                scheduled_start=trip.scheduled_start,
                status=trip.status,
            )
            if trip is not None
            else None
        ),
        bus=(
            BusBriefResponse.model_validate(incident.bus)
            if incident.bus is not None
            else None
        ),
        driver=(
            DriverBriefResponse(
                id=driver.id,
                driver_code=driver.driver_code,
                name=driver.user.username if driver.user is not None else "",
                status=driver.status,
            )
            if driver is not None
            else None
        ),
    )
