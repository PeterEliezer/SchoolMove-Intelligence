"""Flatten boarding relationships into API responses and record validated events.

Both the authenticated web/mobile API and the hardware device API call
:func:`record_boarding_event`, so a sensor-triggered scan follows exactly the
same rules as a manual record: active trip, active route assignment, one
boarding and one exiting event per student per trip.
"""

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.common import (
    AssignmentStatus,
    EnrollmentStatus,
    EventStatus,
    EventType,
    TripStatus,
    VerificationMethod,
)
from app.models.events import BoardingEvent, RfidCard
from app.models.route import StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip
from app.schemas.assignments import StopBriefResponse, StudentBriefResponse
from app.schemas.boarding import (
    BoardingEventResponse,
    BoardingTripBrief,
    PassengerManifestEntry,
)
from app.services.notifications import notify_boarding_event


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


def active_boarding_event(
    db: Session, student_id: int, trip_id: int
) -> BoardingEvent | None:
    return db.scalar(
        select(BoardingEvent).where(
            BoardingEvent.student_id == student_id,
            BoardingEvent.trip_id == trip_id,
            BoardingEvent.event_type == EventType.BOARDING,
            BoardingEvent.status != EventStatus.VOID,
        )
    )


def active_exiting_event(
    db: Session, student_id: int, trip_id: int
) -> BoardingEvent | None:
    return db.scalar(
        select(BoardingEvent).where(
            BoardingEvent.student_id == student_id,
            BoardingEvent.trip_id == trip_id,
            BoardingEvent.event_type == EventType.EXITING,
            BoardingEvent.status != EventStatus.VOID,
        )
    )


def _require_active_assignment(db: Session, trip: Trip, student_id: int) -> None:
    """Only students assigned to this trip's route and bus belong on the manifest."""
    assignment = db.scalar(
        select(StudentTransportAssignment).where(
            StudentTransportAssignment.student_id == student_id,
            StudentTransportAssignment.route_id == trip.route_id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
            or_(
                StudentTransportAssignment.bus_id.is_(None),
                StudentTransportAssignment.bus_id == trip.bus_id,
            ),
        )
    )
    if assignment is None:
        raise HTTPException(
            status_code=422,
            detail="student_id must have an active assignment on this trip's route and bus",
        )


def resolve_rfid_card(db: Session, uid: str) -> RfidCard | None:
    """Return the active card for a normalised UID, or ``None`` when unknown."""
    normalised = "".join(ch for ch in uid.strip().upper() if ch not in " :-_")
    if not normalised:
        return None
    return db.scalar(
        select(RfidCard).where(
            RfidCard.uid == normalised,
            RfidCard.status == EnrollmentStatus.ENROLLED,
        )
    )


def resolve_device_id(
    db: Session,
    student_id: int,
    method: VerificationMethod,
    device_id: str | None,
) -> str | None:
    cleaned = device_id.strip() if isinstance(device_id, str) else None
    cleaned = cleaned or None
    if method is not VerificationMethod.RFID:
        return cleaned

    card = db.scalar(
        select(RfidCard).where(
            RfidCard.student_id == student_id,
            RfidCard.status == EnrollmentStatus.ENROLLED,
        )
    )
    if card is None:
        raise HTTPException(
            status_code=422,
            detail="RFID verification requires an active card linked to this student",
        )
    return cleaned


def resolve_auto_event_type(db: Session, student_id: int, trip_id: int) -> EventType:
    """First scan boards, second scan exits; a completed pair is a conflict."""
    if active_boarding_event(db, student_id, trip_id) is None:
        return EventType.BOARDING
    if active_exiting_event(db, student_id, trip_id) is None:
        return EventType.EXITING
    raise HTTPException(
        status_code=409,
        detail="This student already has boarding and exiting records for this trip",
    )


def record_boarding_event(
    db: Session,
    trip: Trip,
    *,
    student_id: int,
    event_type: EventType,
    verification_method: VerificationMethod,
    device_id: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
    event_timestamp=None,
    client_event_id: str | None = None,
    allow_completed_trip: bool = False,
) -> BoardingEvent:
    """Validate and persist a boarding/exiting event.

    ``allow_completed_trip`` is used only by the authenticated device API when a
    bus stored events offline and synchronises them after the driver completed
    the trip. The caller must also pass the original event timestamp so the
    event can be checked against the trip window.
    """
    if trip.status is not TripStatus.ACTIVE:
        completed_sync = (
            allow_completed_trip
            and trip.status is TripStatus.COMPLETED
            and event_timestamp is not None
            and trip.actual_start is not None
            and trip.actual_end is not None
            and trip.actual_start <= event_timestamp <= trip.actual_end
        )
        if not completed_sync:
            raise HTTPException(
                status_code=409,
                detail="Boarding and exiting events can only be recorded on an active trip",
            )

    if db.get(Student, student_id) is None:
        raise HTTPException(status_code=422, detail="student_id must reference a student")
    _require_active_assignment(db, trip, student_id)

    existing = db.scalar(
        select(BoardingEvent).where(
            BoardingEvent.student_id == student_id,
            BoardingEvent.trip_id == trip.id,
            BoardingEvent.event_type == event_type,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail=f"This student already has a {event_type.value} record for this trip",
        )
    if event_type is EventType.EXITING and active_boarding_event(db, student_id, trip.id) is None:
        raise HTTPException(
            status_code=409,
            detail="A student must board before an exiting event can be recorded",
        )

    resolved_device = resolve_device_id(db, student_id, verification_method, device_id)
    event = BoardingEvent(
        student_id=student_id,
        trip_id=trip.id,
        bus_id=trip.bus_id,
        event_type=event_type,
        event_timestamp=event_timestamp,
        verification_method=verification_method,
        device_id=resolved_device,
        latitude=latitude,
        longitude=longitude,
        client_event_id=client_event_id,
        status=EventStatus.RECORDED,
    )
    db.add(event)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A conflicting boarding or exiting record already exists",
        ) from exc
    db.refresh(event)
    notify_boarding_event(db, event)
    return event


def onboard_count(db: Session, trip_id: int) -> int:
    """Students with a recorded boarding and no recorded exiting on a trip."""
    boarded = set(
        db.scalars(
            select(BoardingEvent.student_id).where(
                BoardingEvent.trip_id == trip_id,
                BoardingEvent.event_type == EventType.BOARDING,
                BoardingEvent.status != EventStatus.VOID,
            )
        ).all()
    )
    exited = set(
        db.scalars(
            select(BoardingEvent.student_id).where(
                BoardingEvent.trip_id == trip_id,
                BoardingEvent.event_type == EventType.EXITING,
                BoardingEvent.status != EventStatus.VOID,
            )
        ).all()
    )
    return len(boarded - exited)
