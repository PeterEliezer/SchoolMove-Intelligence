"""Create in-app notifications for guardians.

There is no SMS, e-mail or push provider in the prototype. Every generated
notification is therefore stored with ``delivery_status=simulated`` so the API
and UI never pretend an external message was actually delivered.
"""

from datetime import date

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.common import (
    AssignmentStatus,
    DeliveryStatus,
    EventType,
    NotificationType,
)
from app.models.events import BoardingEvent
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import StudentTransportAssignment
from app.models.safety import Incident, Notification
from app.models.student import Student
from app.models.trip import Trip


def _guardian_student_pairs_for_student(
    db: Session, student_id: int
) -> list[tuple[Guardian, Student]]:
    rows = db.execute(
        select(Guardian, Student)
        .join(StudentGuardian, StudentGuardian.guardian_id == Guardian.id)
        .join(Student, Student.id == StudentGuardian.student_id)
        .where(StudentGuardian.student_id == student_id)
    ).all()
    return [(guardian, student) for guardian, student in rows]


def _guardian_student_pairs_for_trip(
    db: Session, trip: Trip
) -> list[tuple[Guardian, Student]]:
    rows = db.execute(
        select(Guardian, Student)
        .join(StudentGuardian, StudentGuardian.guardian_id == Guardian.id)
        .join(Student, Student.id == StudentGuardian.student_id)
        .join(
            StudentTransportAssignment,
            StudentTransportAssignment.student_id == Student.id,
        )
        .where(
            StudentTransportAssignment.route_id == trip.route_id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
            or_(
                StudentTransportAssignment.bus_id.is_(None),
                StudentTransportAssignment.bus_id == trip.bus_id,
            ),
        )
        .distinct()
    ).all()
    return [(guardian, student) for guardian, student in rows]


def _guardian_student_pairs_for_bus(
    db: Session, bus_id: int
) -> list[tuple[Guardian, Student]]:
    rows = db.execute(
        select(Guardian, Student)
        .join(StudentGuardian, StudentGuardian.guardian_id == Guardian.id)
        .join(Student, Student.id == StudentGuardian.student_id)
        .join(
            StudentTransportAssignment,
            StudentTransportAssignment.student_id == Student.id,
        )
        .where(
            StudentTransportAssignment.bus_id == bus_id,
            StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
        )
        .distinct()
    ).all()
    return [(guardian, student) for guardian, student in rows]


def _add_notifications(
    db: Session,
    pairs: list[tuple[Guardian, Student]],
    notification_type: NotificationType,
    message: str,
    trip_id: int | None = None,
) -> list[Notification]:
    created: list[Notification] = []
    for guardian, student in pairs:
        notification = Notification(
            guardian_id=guardian.id,
            student_id=student.id,
            trip_id=trip_id,
            notification_type=notification_type,
            message=message,
            delivery_status=DeliveryStatus.SIMULATED,
        )
        db.add(notification)
        created.append(notification)
    if created:
        db.commit()
        for notification in created:
            db.refresh(notification)
    return created


def create_manual_notifications(
    db: Session,
    student: Student,
    notification_type: NotificationType,
    message: str,
    trip_id: int | None = None,
) -> list[Notification]:
    """Create an administrator-authored notification for a student's guardians."""
    return _add_notifications(
        db,
        _guardian_student_pairs_for_student(db, student.id),
        notification_type,
        message,
        trip_id=trip_id,
    )


def notify_boarding_event(db: Session, event: BoardingEvent) -> list[Notification]:
    """Notify every guardian linked to the student who boarded or exited."""
    student = event.student
    trip = event.trip
    if student is None or trip is None:
        return []
    action = "boarded" if event.event_type is EventType.BOARDING else "exited"
    bus = trip.bus.registration_number if trip.bus is not None else "the bus"
    route = trip.route.name if trip.route is not None else "the route"
    notification_type = (
        NotificationType.BOARDING
        if event.event_type is EventType.BOARDING
        else NotificationType.EXITING
    )
    message = (
        f"{student.first_name} {student.last_name} {action} {bus} "
        f"on {route}."
    )
    return _add_notifications(
        db,
        _guardian_student_pairs_for_student(db, student.id),
        notification_type,
        message,
        trip_id=trip.id,
    )


def notify_trip_status(
    db: Session,
    trip: Trip,
    notification_type: NotificationType,
    action: str,
) -> list[Notification]:
    """Notify guardians of students assigned to the trip's route and bus."""
    route = trip.route.name if trip.route is not None else "the route"
    bus = trip.bus.registration_number if trip.bus is not None else "the bus"
    message = f"The {route} trip on {bus} {action}."
    return _add_notifications(
        db,
        _guardian_student_pairs_for_trip(db, trip),
        notification_type,
        message,
        trip_id=trip.id,
    )


def notify_incident(db: Session, incident: Incident) -> list[Notification]:
    """Notify guardians affected by a reported incident."""
    if incident.trip is not None:
        pairs = _guardian_student_pairs_for_trip(db, incident.trip)
        trip_id = incident.trip.id
    elif incident.bus_id is not None:
        pairs = _guardian_student_pairs_for_bus(db, incident.bus_id)
        trip_id = None
    else:
        return []

    label = incident.incident_type.value.replace("_", " ")
    bus = (
        incident.bus.registration_number
        if incident.bus is not None
        else "a school bus"
    )
    message = f"Safety alert: {label} reported for {bus}. {incident.description}"
    return _add_notifications(
        db,
        pairs,
        NotificationType.INCIDENT,
        message[:500],
        trip_id=trip_id,
    )


def notify_inspection_discrepancy(
    db: Session, trip: Trip, notes: str | None
) -> list[Notification]:
    """Notify guardians when an end-of-trip inspection reports a discrepancy."""
    route = trip.route.name if trip.route is not None else "the route"
    bus = trip.bus.registration_number if trip.bus is not None else "the bus"
    suffix = f" {notes.strip()}" if notes and notes.strip() else ""
    message = (
        f"End-of-trip inspection on {route} ({bus}) reported a passenger or bus "
        f"discrepancy.{suffix}"
    )
    return _add_notifications(
        db,
        _guardian_student_pairs_for_trip(db, trip),
        NotificationType.INCIDENT,
        message[:500],
        trip_id=trip.id,
    )


__all__ = [
    "notify_boarding_event",
    "notify_incident",
    "notify_inspection_discrepancy",
    "notify_trip_status",
]
