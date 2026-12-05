"""Boarding and exiting events with a trip passenger manifest (Phase 9).

Events are recorded manually by an administrator or the trip's assigned driver,
or with `verification_method=fingerprint` after checking that the student has an
active enrolled template. The sensor performs matching; this API never receives
a fingerprint image or raw template.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.boarding_access import (
    boarding_event_query_for,
    get_visible_boarding_event,
    require_boarding_reader,
    require_event_manager,
    require_trip_manager,
)
from app.api.trip_access import get_visible_trip, require_trip_reader
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import (
    AssignmentStatus,
    EnrollmentStatus,
    EventStatus,
    EventType,
    TripStatus,
    VerificationMethod,
)
from app.models.events import BoardingEvent, FingerprintEnrollment
from app.models.route import Route, StudentTransportAssignment
from app.models.student import Student
from app.models.trip import Trip
from app.models.user import User
from app.schemas.boarding import (
    BoardingEventCreate,
    BoardingEventListResponse,
    BoardingEventResponse,
    BoardingEventUpdate,
    PassengerManifestResponse,
)
from app.services.boarding import event_to_response, manifest_entry_to_response
from app.services.notifications import notify_boarding_event
from app.services.trips import trip_to_response

router = APIRouter(tags=["boarding"])


def _student_or_422(db: Session, student_id: int) -> Student:
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(status_code=422, detail="student_id must reference a student")
    return student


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


def _resolve_device_id(
    db: Session,
    student_id: int,
    method: VerificationMethod,
    device_id: str | None,
) -> str | None:
    cleaned = device_id.strip() if isinstance(device_id, str) else None
    cleaned = cleaned or None
    if method is not VerificationMethod.FINGERPRINT:
        return cleaned

    query = select(FingerprintEnrollment).where(
        FingerprintEnrollment.student_id == student_id,
        FingerprintEnrollment.status == EnrollmentStatus.ENROLLED,
    )
    if cleaned is not None:
        query = query.where(FingerprintEnrollment.sensor_device_id == cleaned)
    enrollment = db.scalar(query.order_by(FingerprintEnrollment.id))
    if enrollment is None:
        raise HTTPException(
            status_code=422,
            detail="Fingerprint verification requires an enrolled template for this student and device",
        )
    return cleaned or enrollment.sensor_device_id


def _active_boarding(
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


def _active_exiting(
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


def _record_event(
    db: Session,
    user: User,
    payload: BoardingEventCreate,
    event_type: EventType,
) -> BoardingEventResponse:
    trip = get_visible_trip(db, payload.trip_id, user)
    require_trip_manager(db, trip, user)
    if trip.status is not TripStatus.ACTIVE:
        raise HTTPException(
            status_code=409,
            detail="Boarding and exiting events can only be recorded on an active trip",
        )

    _student_or_422(db, payload.student_id)
    _require_active_assignment(db, trip, payload.student_id)

    existing = db.scalar(
        select(BoardingEvent).where(
            BoardingEvent.student_id == payload.student_id,
            BoardingEvent.trip_id == trip.id,
            BoardingEvent.event_type == event_type,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail=f"This student already has a {event_type.value} record for this trip",
        )
    if event_type is EventType.EXITING and _active_boarding(db, payload.student_id, trip.id) is None:
        raise HTTPException(
            status_code=409,
            detail="A student must board before an exiting event can be recorded",
        )

    device_id = _resolve_device_id(
        db, payload.student_id, payload.verification_method, payload.device_id
    )
    event = BoardingEvent(
        student_id=payload.student_id,
        trip_id=trip.id,
        bus_id=trip.bus_id,
        event_type=event_type,
        verification_method=payload.verification_method,
        device_id=device_id,
        latitude=payload.latitude,
        longitude=payload.longitude,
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
    return event_to_response(event)


@router.get(
    "/boarding-events",
    response_model=BoardingEventListResponse,
    summary="List boarding and exiting events (scoped by role)",
)
def list_boarding_events(
    q: str | None = Query(default=None, max_length=100),
    event_type: EventType | None = Query(default=None),
    status_filter: EventStatus | None = Query(default=None, alias="status"),
    trip_id: int | None = Query(default=None, gt=0),
    student_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_boarding_reader),
    db: Session = Depends(get_db),
) -> BoardingEventListResponse:
    query = boarding_event_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        matching_trips = (
            select(Trip.id)
            .join(Route, Route.id == Trip.route_id)
            .join(Bus, Bus.id == Trip.bus_id)
            .where(
                or_(
                    Route.name.ilike(pattern),
                    Bus.registration_number.ilike(pattern),
                )
            )
        )
        query = query.join(Student, Student.id == BoardingEvent.student_id).where(
            or_(
                Student.student_code.ilike(pattern),
                Student.first_name.ilike(pattern),
                Student.last_name.ilike(pattern),
                BoardingEvent.device_id.ilike(pattern),
                BoardingEvent.trip_id.in_(matching_trips),
            )
        )
    if event_type is not None:
        query = query.where(BoardingEvent.event_type == event_type)
    if status_filter is not None:
        query = query.where(BoardingEvent.status == status_filter)
    if trip_id is not None:
        query = query.where(BoardingEvent.trip_id == trip_id)
    if student_id is not None:
        query = query.where(BoardingEvent.student_id == student_id)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    events = db.scalars(
        query.order_by(
            BoardingEvent.event_timestamp.desc(), BoardingEvent.id.desc()
        )
        .limit(limit)
        .offset(offset)
    ).all()
    return BoardingEventListResponse(
        items=[event_to_response(event) for event in events],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/boarding-events/{event_id}",
    response_model=BoardingEventResponse,
    summary="Boarding or exiting event details",
)
def read_boarding_event(
    event_id: int,
    user: User = Depends(require_boarding_reader),
    db: Session = Depends(get_db),
) -> BoardingEventResponse:
    return event_to_response(get_visible_boarding_event(db, event_id, user))


@router.post(
    "/events/boarding",
    response_model=BoardingEventResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record a boarding event",
)
def record_boarding(
    payload: BoardingEventCreate,
    user: User = Depends(require_boarding_reader),
    db: Session = Depends(get_db),
) -> BoardingEventResponse:
    return _record_event(db, user, payload, EventType.BOARDING)


@router.post(
    "/events/exiting",
    response_model=BoardingEventResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record an exiting event",
)
def record_exiting(
    payload: BoardingEventCreate,
    user: User = Depends(require_boarding_reader),
    db: Session = Depends(get_db),
) -> BoardingEventResponse:
    return _record_event(db, user, payload, EventType.EXITING)


@router.patch(
    "/boarding-events/{event_id}",
    response_model=BoardingEventResponse,
    summary="Correct or void a boarding/exiting event",
)
def update_boarding_event(
    event_id: int,
    payload: BoardingEventUpdate,
    user: User = Depends(require_boarding_reader),
    db: Session = Depends(get_db),
) -> BoardingEventResponse:
    event = get_visible_boarding_event(db, event_id, user)
    require_event_manager(db, event, user)

    changes = payload.model_dump(exclude_unset=True)
    for required_field in ("status", "verification_method"):
        if required_field in changes and changes[required_field] is None:
            raise HTTPException(
                status_code=422, detail=f"{required_field} cannot be null"
            )

    method = changes.get("verification_method", event.verification_method)
    device_id = changes.get("device_id", event.device_id)
    resolved_device = _resolve_device_id(db, event.student_id, method, device_id)
    if "device_id" in changes or "verification_method" in changes:
        changes["device_id"] = resolved_device

    target_status = changes.get("status", event.status)
    if (
        event.event_type is EventType.EXITING
        and target_status is not EventStatus.VOID
        and _active_boarding(db, event.student_id, event.trip_id) is None
    ):
        raise HTTPException(
            status_code=409,
            detail="A student must have a valid boarding record before an exiting record is active",
        )
    if (
        event.event_type is EventType.BOARDING
        and target_status is EventStatus.VOID
        and _active_exiting(db, event.student_id, event.trip_id) is not None
    ):
        raise HTTPException(
            status_code=409,
            detail="Void the exiting record before voiding this boarding record",
        )

    for field, value in changes.items():
        setattr(event, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A conflicting boarding or exiting record already exists",
        ) from exc
    db.refresh(event)
    return event_to_response(event)


@router.get(
    "/trips/{trip_id}/passengers",
    response_model=PassengerManifestResponse,
    summary="Passenger manifest for a trip (scoped by role)",
)
def read_trip_manifest(
    trip_id: int,
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> PassengerManifestResponse:
    trip = get_visible_trip(db, trip_id, user)

    assignments = db.scalars(
        select(StudentTransportAssignment)
        .join(Student, Student.id == StudentTransportAssignment.student_id)
        .where(
            StudentTransportAssignment.route_id == trip.route_id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
            StudentTransportAssignment.effective_date <= date.today(),
            or_(
                StudentTransportAssignment.bus_id.is_(None),
                StudentTransportAssignment.bus_id == trip.bus_id,
            ),
        )
        .order_by(
            Student.last_name,
            Student.first_name,
            Student.id,
            StudentTransportAssignment.effective_date.desc(),
            StudentTransportAssignment.id.desc(),
        )
    ).all()

    # Keep the newest assignment per student so a route change history cannot
    # duplicate a passenger on the manifest.
    unique_assignments: list[StudentTransportAssignment] = []
    seen_students: set[int] = set()
    for assignment in assignments:
        if assignment.student_id in seen_students:
            continue
        seen_students.add(assignment.student_id)
        unique_assignments.append(assignment)

    events = db.scalars(
        select(BoardingEvent).where(BoardingEvent.trip_id == trip.id)
    ).all()
    valid_events = {
        (event.student_id, event.event_type): event
        for event in events
        if event.status is not EventStatus.VOID
    }

    items = [
        manifest_entry_to_response(
            assignment,
            valid_events.get((assignment.student_id, EventType.BOARDING)),
            valid_events.get((assignment.student_id, EventType.EXITING)),
        )
        for assignment in unique_assignments
    ]
    return PassengerManifestResponse(
        trip=trip_to_response(trip),
        items=items,
        expected=len(items),
        boarded=sum(1 for entry in items if entry.boarding is not None),
        exited=sum(1 for entry in items if entry.exiting is not None),
    )
