"""Flatten boarding relationships into API responses and manifest entries."""

from app.models.events import BoardingEvent
from app.models.route import StudentTransportAssignment
from app.schemas.assignments import StopBriefResponse, StudentBriefResponse
from app.schemas.boarding import (
    BoardingEventResponse,
    BoardingTripBrief,
    PassengerManifestEntry,
)


def event_to_response(event: BoardingEvent) -> BoardingEventResponse:
    return BoardingEventResponse(
        id=event.id,
        student_id=event.student_id,
        trip_id=event.trip_id,
        bus_id=event.bus_id,
        event_type=event.event_type,
        event_timestamp=event.event_timestamp,
        latitude=event.latitude,
        longitude=event.longitude,
        verification_method=event.verification_method,
        device_id=event.device_id,
        status=event.status,
        student=StudentBriefResponse.model_validate(event.student),
        trip=BoardingTripBrief(
            id=event.trip.id,
            route_name=event.trip.route.name if event.trip.route is not None else "",
            bus_registration_number=(
                event.trip.bus.registration_number if event.trip.bus is not None else ""
            ),
            scheduled_start=event.trip.scheduled_start,
            status=event.trip.status,
        ),
    )


def manifest_entry_to_response(
    assignment: StudentTransportAssignment,
    boarding: BoardingEvent | None,
    exiting: BoardingEvent | None,
) -> PassengerManifestEntry:
    state = "exited" if exiting is not None else "boarded" if boarding is not None else "pending"
    return PassengerManifestEntry(
        student=StudentBriefResponse.model_validate(assignment.student),
        assignment_id=assignment.id,
        pickup_stop=(
            StopBriefResponse.model_validate(assignment.pickup_stop)
            if assignment.pickup_stop is not None
            else None
        ),
        dropoff_stop=(
            StopBriefResponse.model_validate(assignment.dropoff_stop)
            if assignment.dropoff_stop is not None
            else None
        ),
        boarding=event_to_response(boarding) if boarding is not None else None,
        exiting=event_to_response(exiting) if exiting is not None else None,
        state=state,
    )
