"""Create idempotent sample school data for local UI verification.

Run from the backend directory after creating local users:

    .\\.venv\\Scripts\\python.exe scripts\\seed_sample_data.py

This is sample data only. It creates a guardian profile for the ``parent``
user, a driver profile for the ``driver`` user, two linked children, one bus,
one route with stops, active transport assignments, an active trip, one boarding
record and one simulated GPS position. Existing rows are never duplicated.
"""

import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.database.session import SessionLocal  # noqa: E402
from app.models.bus import Bus, BusDriverAssignment  # noqa: E402
from app.models.common import (  # noqa: E402
    AssignmentStatus,
    DeliveryStatus,
    EventType,
    GpsSource,
    IncidentStatus,
    IncidentType,
    NotificationType,
    TripStatus,
    TripType,
    UserRole,
    VerificationMethod,
)
from app.models.driver import Driver  # noqa: E402
from app.models.events import BoardingEvent, GpsPosition  # noqa: E402
from app.models.guardian import Guardian, StudentGuardian  # noqa: E402
from app.models.route import Route, Stop, StudentTransportAssignment  # noqa: E402
from app.models.safety import BusInspection, Incident, Notification  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.trip import Trip  # noqa: E402
from app.models.user import User  # noqa: E402


def _user(db, username: str) -> User | None:
    return db.scalar(select(User).where(User.username == username))


def _student(db, code: str) -> Student | None:
    return db.scalar(select(Student).where(Student.student_code == code))


def main() -> None:
    with SessionLocal() as db:
        parent_user = _user(db, "parent")
        driver_user = _user(db, "driver")
        if parent_user is None or parent_user.role is not UserRole.GUARDIAN:
            print("Missing guardian user. Run scripts/seed_dev_users.py first.")
            return
        if driver_user is None or driver_user.role is not UserRole.DRIVER:
            print("Missing driver user. Run scripts/seed_dev_users.py first.")
            return

        guardian = db.scalar(select(Guardian).where(Guardian.user_id == parent_user.id))
        if guardian is None:
            guardian = Guardian(
                user_id=parent_user.id,
                name="Sample Parent",
                phone="0788000100",
                email=parent_user.email,
            )
            db.add(guardian)
            db.flush()
            print("created guardian profile for parent")

        driver = db.scalar(select(Driver).where(Driver.user_id == driver_user.id))
        if driver is None:
            driver = Driver(
                user_id=driver_user.id,
                driver_code="SAMPLE-DRV-01",
                phone="0788000101",
            )
            db.add(driver)
            db.flush()
            print("created driver profile for driver")

        students: list[Student] = []
        for code, first, last, class_name in (
            ("SAMPLE-001", "Aline", "Uwimana", "S1A"),
            ("SAMPLE-002", "Eric", "Niyonzima", "S1B"),
        ):
            student = _student(db, code)
            if student is None:
                student = Student(
                    student_code=code,
                    first_name=first,
                    last_name=last,
                    class_name=class_name,
                )
                db.add(student)
                db.flush()
                print(f"created student {code}")
            students.append(student)

        for student in students:
            link = db.scalar(
                select(StudentGuardian).where(
                    StudentGuardian.guardian_id == guardian.id,
                    StudentGuardian.student_id == student.id,
                )
            )
            if link is None:
                db.add(
                    StudentGuardian(
                        guardian_id=guardian.id,
                        student_id=student.id,
                        is_primary=True,
                    )
                )
                print(f"linked {student.student_code} to parent")

        bus = db.scalar(select(Bus).where(Bus.registration_number == "RAD-001"))
        if bus is None:
            bus = Bus(
                registration_number="RAD-001",
                name="Sample Bus A",
                capacity=40,
                device_id="GPS-SAMPLE-01",
            )
            db.add(bus)
            db.flush()
            print("created bus RAD-001")

        route = db.scalar(select(Route).where(Route.name == "Musanze Morning Loop"))
        if route is None:
            route = Route(
                name="Musanze Morning Loop",
                description="Sample route through Muhoza and Cyuve to the school gate.",
            )
            db.add(route)
            db.flush()
            print("created route Musanze Morning Loop")

        stop_specs = [
            ("Muhoza Center", -1.4990, 29.6340, 1),
            ("Cyuve Stop", -1.4930, 29.6420, 2),
            ("School Gate", -1.5030, 29.6500, 3),
        ]
        stops: list[Stop] = []
        for name, latitude, longitude, sequence in stop_specs:
            stop = db.scalar(
                select(Stop).where(
                    Stop.route_id == route.id, Stop.sequence_number == sequence
                )
            )
            if stop is None:
                stop = Stop(
                    route_id=route.id,
                    name=name,
                    latitude=latitude,
                    longitude=longitude,
                    sequence_number=sequence,
                )
                db.add(stop)
                db.flush()
                print(f"created stop {name}")
            stops.append(stop)

        driver_link = db.scalar(
            select(BusDriverAssignment).where(
                BusDriverAssignment.bus_id == bus.id,
                BusDriverAssignment.driver_id == driver.id,
                BusDriverAssignment.effective_date == date.today(),
            )
        )
        if driver_link is None:
            db.add(
                BusDriverAssignment(
                    bus_id=bus.id,
                    driver_id=driver.id,
                    effective_date=date.today(),
                    status=AssignmentStatus.ACTIVE,
                )
            )
            print("assigned driver to bus")

        for index, student in enumerate(students):
            assignment = db.scalar(
                select(StudentTransportAssignment).where(
                    StudentTransportAssignment.student_id == student.id,
                    StudentTransportAssignment.route_id == route.id,
                    StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
                )
            )
            if assignment is None:
                db.add(
                    StudentTransportAssignment(
                        student_id=student.id,
                        route_id=route.id,
                        bus_id=bus.id,
                        pickup_stop_id=stops[0].id,
                        dropoff_stop_id=stops[-1].id,
                        effective_date=date.today(),
                        status=AssignmentStatus.ACTIVE,
                    )
                )
                print(f"assigned {student.student_code} to route/bus")

        db.flush()

        trip = db.scalar(
            select(Trip).where(
                Trip.route_id == route.id,
                Trip.bus_id == bus.id,
                Trip.scheduled_start >= datetime.combine(date.today(), time.min),
            )
        )
        if trip is None:
            start = datetime.combine(date.today(), time(7, 0))
            trip = Trip(
                route_id=route.id,
                bus_id=bus.id,
                driver_id=driver.id,
                trip_type=TripType.MORNING,
                scheduled_start=start,
                actual_start=datetime.now().replace(microsecond=0),
                status=TripStatus.ACTIVE,
            )
            db.add(trip)
            db.flush()
            print("created active morning trip")
        elif trip.status is TripStatus.SCHEDULED:
            trip.status = TripStatus.ACTIVE
            trip.actual_start = datetime.now().replace(microsecond=0)
            print("marked existing morning trip active")

        boarding = db.scalar(
            select(BoardingEvent).where(
                BoardingEvent.student_id == students[0].id,
                BoardingEvent.trip_id == trip.id,
                BoardingEvent.event_type == EventType.BOARDING,
            )
        )
        if boarding is None:
            db.add(
                BoardingEvent(
                    student_id=students[0].id,
                    trip_id=trip.id,
                    bus_id=bus.id,
                    event_type=EventType.BOARDING,
                    verification_method=VerificationMethod.MANUAL,
                    latitude=stops[0].latitude,
                    longitude=stops[0].longitude,
                )
            )
            print(f"recorded boarding for {students[0].student_code}")

        position = db.scalar(
            select(GpsPosition).where(
                GpsPosition.bus_id == bus.id,
                GpsPosition.trip_id == trip.id,
            )
        )
        if position is None:
            db.add(
                GpsPosition(
                    bus_id=bus.id,
                    trip_id=trip.id,
                    latitude=-1.4965,
                    longitude=29.6385,
                    accuracy=8.0,
                    source=GpsSource.SIMULATION,
                )
            )
            print("recorded simulated GPS position")

        completed_start = datetime.combine(date.today() - timedelta(days=1), time(16, 0))
        completed_trip = db.scalar(
            select(Trip).where(
                Trip.route_id == route.id,
                Trip.bus_id == bus.id,
                Trip.driver_id == driver.id,
                Trip.status == TripStatus.COMPLETED,
            )
        )
        if completed_trip is None:
            completed_trip = Trip(
                route_id=route.id,
                bus_id=bus.id,
                driver_id=driver.id,
                trip_type=TripType.AFTERNOON,
                scheduled_start=completed_start,
                actual_start=completed_start + timedelta(minutes=2),
                actual_end=completed_start + timedelta(minutes=35),
                status=TripStatus.COMPLETED,
            )
            db.add(completed_trip)
            db.flush()
            print("created completed afternoon trip")

        inspection = db.scalar(
            select(BusInspection).where(BusInspection.trip_id == completed_trip.id)
        )
        if inspection is None:
            db.add(
                BusInspection(
                    trip_id=completed_trip.id,
                    driver_id=driver.id,
                    passenger_reconciled=True,
                    bus_physically_inspected=True,
                    discrepancy_reported=False,
                    notes="All passengers accounted for; bus checked front to back.",
                    completed_at=completed_start + timedelta(minutes=40),
                )
            )
            print("recorded end-of-trip inspection")

        incident = db.scalar(
            select(Incident).where(
                Incident.trip_id == trip.id,
                Incident.incident_type == IncidentType.DELAYED_TRIP,
            )
        )
        if incident is None:
            db.add(
                Incident(
                    trip_id=trip.id,
                    bus_id=bus.id,
                    driver_id=driver.id,
                    incident_type=IncidentType.DELAYED_TRIP,
                    description="Roadworks near Muhoza delayed the morning loop by ten minutes.",
                    latitude=stops[0].latitude,
                    longitude=stops[0].longitude,
                    status=IncidentStatus.RESOLVED,
                )
            )
            print("reported a sample resolved incident")

        notification = db.scalar(
            select(Notification).where(
                Notification.guardian_id == guardian.id,
                Notification.notification_type == NotificationType.BOARDING,
            )
        )
        if notification is None:
            db.add(
                Notification(
                    guardian_id=guardian.id,
                    student_id=students[0].id,
                    trip_id=trip.id,
                    notification_type=NotificationType.BOARDING,
                    message=(
                        f"{students[0].first_name} {students[0].last_name} boarded "
                        f"{bus.registration_number} on {route.name}."
                    ),
                    delivery_status=DeliveryStatus.SIMULATED,
                )
            )
            print("queued a simulated guardian notification")

        db.commit()

        print("\nSample data ready:")
        print(f"  guardian : {guardian.name} (id {guardian.id})")
        print(f"  children : {', '.join(student.student_code for student in students)}")
        print("  route    : Musanze Morning Loop")
        print("  login    : parent (password created by scripts/seed_dev_users.py)")


if __name__ == "__main__":
    main()
