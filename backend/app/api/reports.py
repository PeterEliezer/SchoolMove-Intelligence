"""Operational reports and history feeds (Phase 13).

Reports are read-only projections over the existing tables. They never create
records and they reuse the same role-scoping helpers as the live screens:
administrators see the whole school, drivers see their own trips, and guardians
see only trips used by their children's active transport assignments.
"""

from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.people_access import guardian_profile_for
from app.api.trip_access import require_trip_reader, trip_query_for
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import (
    AssignmentStatus,
    EventStatus,
    EventType,
    IncidentStatus,
    IncidentType,
    TripStatus,
    UserRole,
)
from app.models.driver import Driver
from app.models.events import BoardingEvent
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, StudentTransportAssignment
from app.models.safety import BusInspection, Incident, Notification
from app.models.student import Student
from app.models.trip import Trip
from app.models.user import User
from app.schemas.assignments import StudentBriefResponse
from app.schemas.reports import (
    AttendanceItem,
    AttendanceReportResponse,
    AttendanceSummary,
    ChildHistory,
    ChildTripEntry,
    ChildrenHistoryResponse,
    IncidentReportResponse,
    ReportOverviewResponse,
    ReportTotals,
    TripHistoryItem,
    TripHistoryResponse,
)

router = APIRouter(prefix="/reports", tags=["reports"])

admin_only = require_roles(UserRole.ADMIN)


def _range_bounds(
    since: date | None, until: date | None
) -> tuple[datetime | None, datetime | None]:
    """Turn inclusive calendar dates into a half-open datetime range."""
    if since is not None and until is not None and since > until:
        raise HTTPException(
            status_code=422, detail="since must be on or before until"
        )
    start = datetime.combine(since, time.min) if since is not None else None
    end = (
        datetime.combine(until + timedelta(days=1), time.min)
        if until is not None
        else None
    )
    return start, end


def _trip_filters(
    start: datetime | None, end: datetime | None
) -> list:
    filters = []
    if start is not None:
        filters.append(Trip.scheduled_start >= start)
    if end is not None:
        filters.append(Trip.scheduled_start < end)
    return filters


def _incident_filters(
    start: datetime | None, end: datetime | None
) -> list:
    filters = []
    if start is not None:
        filters.append(Incident.reported_at >= start)
    if end is not None:
        filters.append(Incident.reported_at < end)
    return filters


def _driver_name(trip: Trip) -> str:
    if trip.driver is None:
        return ""
    if trip.driver.user is not None:
        return trip.driver.user.username
    return trip.driver.driver_code


def _trip_load_options():
    return (
        joinedload(Trip.route),
        joinedload(Trip.bus),
        joinedload(Trip.driver).joinedload(Driver.user),
        joinedload(Trip.inspection),
    )


def _event_totals(
    db: Session, trip_ids: list[int]
) -> dict[int, dict[EventType, int]]:
    totals: dict[int, dict[EventType, int]] = {}
    if not trip_ids:
        return totals
    rows = db.execute(
        select(
            BoardingEvent.trip_id,
            BoardingEvent.event_type,
            func.count(BoardingEvent.id),
        )
        .where(
            BoardingEvent.trip_id.in_(trip_ids),
            BoardingEvent.status != EventStatus.VOID,
        )
        .group_by(BoardingEvent.trip_id, BoardingEvent.event_type)
    ).all()
    for trip_id, event_type, count in rows:
        totals.setdefault(trip_id, {})[event_type] = count
    return totals


def _expected_passengers(
    db: Session, trips: list[Trip]
) -> dict[int, int]:
    """Count active assignments per trip using the trip's route, bus and date."""
    if not trips:
        return {}
    route_ids = {trip.route_id for trip in trips}
    rows = db.execute(
        select(
            StudentTransportAssignment.route_id,
            StudentTransportAssignment.bus_id,
            StudentTransportAssignment.student_id,
            StudentTransportAssignment.effective_date,
        ).where(
            StudentTransportAssignment.route_id.in_(route_ids),
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
        )
    ).all()
    assignments = [
        (route_id, bus_id, student_id, effective_date)
        for route_id, bus_id, student_id, effective_date in rows
    ]
    expected: dict[int, int] = {}
    for trip in trips:
        trip_date = trip.scheduled_start.date()
        students = {
            student_id
            for route_id, bus_id, student_id, effective_date in assignments
            if route_id == trip.route_id
            and (bus_id is None or bus_id == trip.bus_id)
            and effective_date <= trip_date
        }
        expected[trip.id] = len(students)
    return expected


def _trip_history_item(
    trip: Trip,
    events: dict[EventType, int],
    expected: int,
) -> TripHistoryItem:
    inspection = trip.inspection
    return TripHistoryItem(
        id=trip.id,
        route_id=trip.route_id,
        bus_id=trip.bus_id,
        driver_id=trip.driver_id,
        route_name=trip.route.name if trip.route is not None else "",
        bus_registration_number=(
            trip.bus.registration_number if trip.bus is not None else ""
        ),
        driver_name=_driver_name(trip),
        trip_type=trip.trip_type,
        scheduled_start=trip.scheduled_start,
        actual_start=trip.actual_start,
        actual_end=trip.actual_end,
        status=trip.status,
        expected_passengers=expected,
        boarded=events.get(EventType.BOARDING, 0),
        exited=events.get(EventType.EXITING, 0),
        inspection_completed=inspection is not None,
        inspection_discrepancy=(
            inspection.discrepancy_reported if inspection is not None else False
        ),
        inspection_completed_at=(
            inspection.completed_at if inspection is not None else None
        ),
    )


@router.get(
    "/overview",
    response_model=ReportOverviewResponse,
    summary="School-wide operations summary (administrator only)",
)
def report_overview(
    since: date | None = Query(default=None),
    until: date | None = Query(default=None),
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> ReportOverviewResponse:
    start, end = _range_bounds(since, until)
    trip_filters = _trip_filters(start, end)
    incident_filters = _incident_filters(start, end)

    total_students = db.scalar(select(func.count(Student.id))) or 0
    total_guardians = db.scalar(select(func.count(Guardian.id))) or 0
    total_buses = db.scalar(select(func.count(Bus.id))) or 0
    total_drivers = db.scalar(select(func.count(Driver.id))) or 0
    total_routes = db.scalar(select(func.count(Route.id))) or 0
    total_trips = db.scalar(select(func.count(Trip.id)).where(*trip_filters)) or 0

    notification_filters = []
    if start is not None:
        notification_filters.append(Notification.created_at >= start)
    if end is not None:
        notification_filters.append(Notification.created_at < end)
    total_notifications = (
        db.scalar(
            select(func.count(Notification.id)).where(*notification_filters)
        )
        or 0
    )
    total_incidents = (
        db.scalar(select(func.count(Incident.id)).where(*incident_filters)) or 0
    )
    total_inspections = (
        db.scalar(
            select(func.count(BusInspection.id))
            .join(Trip, Trip.id == BusInspection.trip_id)
            .where(*trip_filters)
        )
        or 0
    )

    trips_by_status = {status.value: 0 for status in TripStatus}
    for status, count in db.execute(
        select(Trip.status, func.count(Trip.id))
        .where(*trip_filters)
        .group_by(Trip.status)
    ).all():
        trips_by_status[status.value] = count

    incidents_by_type = {incident_type.value: 0 for incident_type in IncidentType}
    for incident_type, count in db.execute(
        select(Incident.incident_type, func.count(Incident.id))
        .where(*incident_filters)
        .group_by(Incident.incident_type)
    ).all():
        incidents_by_type[incident_type.value] = count

    incidents_by_status = {status.value: 0 for status in IncidentStatus}
    for status, count in db.execute(
        select(Incident.status, func.count(Incident.id))
        .where(*incident_filters)
        .group_by(Incident.status)
    ).all():
        incidents_by_status[status.value] = count

    event_counts = {
        event_type: count
        for event_type, count in db.execute(
            select(BoardingEvent.event_type, func.count(BoardingEvent.id))
            .join(Trip, Trip.id == BoardingEvent.trip_id)
            .where(
                *trip_filters,
                BoardingEvent.status != EventStatus.VOID,
            )
            .group_by(BoardingEvent.event_type)
        ).all()
    }

    completed_filters = [*trip_filters, Trip.status == TripStatus.COMPLETED]
    completed_trips = (
        db.scalar(select(func.count(Trip.id)).where(*completed_filters)) or 0
    )
    trips_with_inspection = (
        db.scalar(
            select(func.count(BusInspection.id))
            .join(Trip, Trip.id == BusInspection.trip_id)
            .where(*completed_filters)
        )
        or 0
    )
    discrepancies = (
        db.scalar(
            select(func.count(BusInspection.id))
            .join(Trip, Trip.id == BusInspection.trip_id)
            .where(*completed_filters, BusInspection.discrepancy_reported.is_(True))
        )
        or 0
    )

    return ReportOverviewResponse(
        generated_at=datetime.now(timezone.utc).replace(tzinfo=None),
        since=since,
        until=until,
        totals=ReportTotals(
            students=total_students,
            guardians=total_guardians,
            buses=total_buses,
            drivers=total_drivers,
            routes=total_routes,
            trips=total_trips,
            notifications=total_notifications,
            incidents=total_incidents,
            inspections=total_inspections,
        ),
        trips_by_status=trips_by_status,
        incidents_by_type=incidents_by_type,
        incidents_by_status=incidents_by_status,
        attendance=AttendanceSummary(
            boarding_events=event_counts.get(EventType.BOARDING, 0),
            exiting_events=event_counts.get(EventType.EXITING, 0),
            completed_trips=completed_trips,
            trips_with_inspection=trips_with_inspection,
            trips_missing_inspection=max(completed_trips - trips_with_inspection, 0),
            inspections_with_discrepancy=discrepancies,
        ),
    )


@router.get(
    "/trips",
    response_model=TripHistoryResponse,
    summary="Trip history with boarding and inspection counts (scoped by role)",
)
def report_trips(
    status_filter: TripStatus | None = Query(default=None, alias="status"),
    route_id: int | None = Query(default=None, gt=0),
    bus_id: int | None = Query(default=None, gt=0),
    driver_id: int | None = Query(default=None, gt=0),
    since: date | None = Query(default=None),
    until: date | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_trip_reader),
    db: Session = Depends(get_db),
) -> TripHistoryResponse:
    start, end = _range_bounds(since, until)
    query = trip_query_for(db, user)
    filters = _trip_filters(start, end)
    if status_filter is not None:
        filters.append(Trip.status == status_filter)
    if route_id is not None:
        filters.append(Trip.route_id == route_id)
    if bus_id is not None:
        filters.append(Trip.bus_id == bus_id)
    if driver_id is not None:
        filters.append(Trip.driver_id == driver_id)
    if filters:
        query = query.where(*filters)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    trips = db.scalars(
        query.options(*_trip_load_options())
        .order_by(Trip.scheduled_start.desc(), Trip.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    trip_ids = [trip.id for trip in trips]
    event_totals = _event_totals(db, trip_ids)
    expected = _expected_passengers(db, list(trips))

    return TripHistoryResponse(
        items=[
            _trip_history_item(
                trip, event_totals.get(trip.id, {}), expected.get(trip.id, 0)
            )
            for trip in trips
        ],
        total=total,
        limit=limit,
        offset=offset,
        since=since,
        until=until,
    )


@router.get(
    "/incidents",
    response_model=IncidentReportResponse,
    summary="Incident breakdown for a period (administrator only)",
)
def report_incidents(
    since: date | None = Query(default=None),
    until: date | None = Query(default=None),
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> IncidentReportResponse:
    start, end = _range_bounds(since, until)
    filters = _incident_filters(start, end)

    total = db.scalar(select(func.count(Incident.id)).where(*filters)) or 0
    by_status = {status.value: 0 for status in IncidentStatus}
    for status, count in db.execute(
        select(Incident.status, func.count(Incident.id))
        .where(*filters)
        .group_by(Incident.status)
    ).all():
        by_status[status.value] = count
    by_type = {incident_type.value: 0 for incident_type in IncidentType}
    for incident_type, count in db.execute(
        select(Incident.incident_type, func.count(Incident.id))
        .where(*filters)
        .group_by(Incident.incident_type)
    ).all():
        by_type[incident_type.value] = count

    return IncidentReportResponse(
        generated_at=datetime.now(timezone.utc).replace(tzinfo=None),
        since=since,
        until=until,
        total=total,
        open=by_status[IncidentStatus.OPEN.value],
        investigating=by_status[IncidentStatus.INVESTIGATING.value],
        resolved=by_status[IncidentStatus.RESOLVED.value],
        closed=by_status[IncidentStatus.CLOSED.value],
        by_type=by_type,
        by_status=by_status,
    )


@router.get(
    "/attendance",
    response_model=AttendanceReportResponse,
    summary="Per-student boarding and exiting activity (administrator only)",
)
def report_attendance(
    route_id: int | None = Query(default=None, gt=0),
    bus_id: int | None = Query(default=None, gt=0),
    since: date | None = Query(default=None),
    until: date | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> AttendanceReportResponse:
    start, end = _range_bounds(since, until)
    filters = [BoardingEvent.status != EventStatus.VOID]
    if start is not None:
        filters.append(BoardingEvent.event_timestamp >= start)
    if end is not None:
        filters.append(BoardingEvent.event_timestamp < end)
    if route_id is not None:
        filters.append(Trip.route_id == route_id)
    if bus_id is not None:
        filters.append(Trip.bus_id == bus_id)

    student_ids = (
        select(BoardingEvent.student_id)
        .join(Trip, Trip.id == BoardingEvent.trip_id)
        .where(*filters)
        .distinct()
        .subquery()
    )
    total = db.scalar(select(func.count()).select_from(student_ids)) or 0

    rows = db.execute(
        select(
            Student,
            func.count(func.distinct(BoardingEvent.trip_id)),
            func.sum(
                case((BoardingEvent.event_type == EventType.BOARDING, 1), else_=0)
            ),
            func.sum(
                case((BoardingEvent.event_type == EventType.EXITING, 1), else_=0)
            ),
            func.max(BoardingEvent.event_timestamp),
        )
        .join(BoardingEvent, BoardingEvent.student_id == Student.id)
        .join(Trip, Trip.id == BoardingEvent.trip_id)
        .where(*filters)
        .group_by(Student.id)
        .order_by(
            func.sum(
                case((BoardingEvent.event_type == EventType.BOARDING, 1), else_=0)
            ).desc(),
            Student.last_name,
            Student.first_name,
            Student.id,
        )
        .limit(limit)
        .offset(offset)
    ).all()

    return AttendanceReportResponse(
        items=[
            AttendanceItem(
                student=StudentBriefResponse.model_validate(student),
                trips=trips or 0,
                boarding_events=boarded or 0,
                exiting_events=exited or 0,
                last_event_at=last_event,
            )
            for student, trips, boarded, exited, last_event in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
        since=since,
        until=until,
    )


@router.get(
    "/children",
    response_model=ChildrenHistoryResponse,
    summary="Per-child trip history for the signed-in guardian",
)
def report_children(
    since: date | None = Query(default=None),
    until: date | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    _guardian: User = Depends(require_roles(UserRole.GUARDIAN)),
    db: Session = Depends(get_db),
) -> ChildrenHistoryResponse:
    start, end = _range_bounds(since, until)
    guardian = guardian_profile_for(db, _guardian)
    if guardian is None:
        return ChildrenHistoryResponse(children=[], since=since, until=until)

    students = db.scalars(
        select(Student)
        .join(StudentGuardian, StudentGuardian.student_id == Student.id)
        .where(StudentGuardian.guardian_id == guardian.id)
        .order_by(Student.last_name, Student.first_name, Student.id)
    ).all()

    children: list[ChildHistory] = []
    for student in students:
        assignments = db.scalars(
            select(StudentTransportAssignment).where(
                StudentTransportAssignment.student_id == student.id,
                StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
            )
        ).all()
        trip_conditions = []
        for assignment in assignments:
            condition = and_(
                Trip.route_id == assignment.route_id,
                Trip.scheduled_start
                >= datetime.combine(assignment.effective_date, time.min),
            )
            if assignment.bus_id is not None:
                condition = and_(condition, Trip.bus_id == assignment.bus_id)
            trip_conditions.append(condition)

        if not trip_conditions:
            children.append(
                ChildHistory(
                    student=StudentBriefResponse.model_validate(student),
                    trips=0,
                    items=[],
                )
            )
            continue

        query = select(Trip).where(or_(*trip_conditions))
        if start is not None:
            query = query.where(Trip.scheduled_start >= start)
        if end is not None:
            query = query.where(Trip.scheduled_start < end)
        total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
        trips = db.scalars(
            query.options(
                joinedload(Trip.route), joinedload(Trip.bus)
            )
            .order_by(Trip.scheduled_start.desc(), Trip.id.desc())
            .limit(limit)
        ).all()

        trip_ids = [trip.id for trip in trips]
        events: dict[tuple[int, EventType], BoardingEvent] = {}
        if trip_ids:
            for event in db.scalars(
                select(BoardingEvent).where(
                    BoardingEvent.student_id == student.id,
                    BoardingEvent.trip_id.in_(trip_ids),
                    BoardingEvent.status != EventStatus.VOID,
                )
            ).all():
                events[(event.trip_id, event.event_type)] = event

        items: list[ChildTripEntry] = []
        for trip in trips:
            boarding = events.get((trip.id, EventType.BOARDING))
            exiting = events.get((trip.id, EventType.EXITING))
            state = (
                "exited"
                if exiting is not None
                else "boarded"
                if boarding is not None
                else "pending"
            )
            items.append(
                ChildTripEntry(
                    trip_id=trip.id,
                    route_name=trip.route.name if trip.route is not None else "",
                    bus_registration_number=(
                        trip.bus.registration_number if trip.bus is not None else ""
                    ),
                    scheduled_start=trip.scheduled_start,
                    status=trip.status,
                    boarded_at=(
                        boarding.event_timestamp if boarding is not None else None
                    ),
                    exited_at=(
                        exiting.event_timestamp if exiting is not None else None
                    ),
                    state=state,
                )
            )
        children.append(
            ChildHistory(
                student=StudentBriefResponse.model_validate(student),
                trips=total,
                items=items,
            )
        )

    return ChildrenHistoryResponse(
        children=children, since=since, until=until
    )


__all__ = ["router"]
