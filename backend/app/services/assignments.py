"""Flatten student transport assignments into API responses."""

from app.models.route import StudentTransportAssignment
from app.schemas.assignments import (
    BusBriefResponse,
    RouteBriefResponse,
    StopBriefResponse,
    StudentBriefResponse,
    TransportAssignmentResponse,
)


def assignment_to_response(assignment: StudentTransportAssignment) -> TransportAssignmentResponse:
    return TransportAssignmentResponse(
        id=assignment.id,
        student_id=assignment.student_id,
        route_id=assignment.route_id,
        bus_id=assignment.bus_id,
        pickup_stop_id=assignment.pickup_stop_id,
        dropoff_stop_id=assignment.dropoff_stop_id,
        effective_date=assignment.effective_date,
        status=assignment.status,
        student=StudentBriefResponse.model_validate(assignment.student),
        route=RouteBriefResponse.model_validate(assignment.route),
        bus=BusBriefResponse.model_validate(assignment.bus) if assignment.bus else None,
        pickup_stop=(
            StopBriefResponse.model_validate(assignment.pickup_stop)
            if assignment.pickup_stop
            else None
        ),
        dropoff_stop=(
            StopBriefResponse.model_validate(assignment.dropoff_stop)
            if assignment.dropoff_stop
            else None
        ),
    )
