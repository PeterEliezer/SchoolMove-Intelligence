"""Import every model so Alembic autogenerate sees the complete schema."""

from app.database.base import Base
from app.models.bus import Bus, BusDriverAssignment
from app.models.device import Device
from app.models.driver import Driver
from app.models.events import BoardingEvent, FingerprintEnrollment, GpsPosition
from app.models.guardian import Guardian, StudentGuardian
from app.models.route import Route, Stop, StudentTransportAssignment
from app.models.safety import BusInspection, DeviceEvent, Incident, Notification
from app.models.student import Student
from app.models.trip import Trip
from app.models.user import User

__all__ = [
    "Base",
    "User",
    "Student",
    "Guardian",
    "StudentGuardian",
    "Driver",
    "Bus",
    "BusDriverAssignment",
    "Route",
    "Stop",
    "StudentTransportAssignment",
    "Trip",
    "FingerprintEnrollment",
    "BoardingEvent",
    "GpsPosition",
    "Incident",
    "Notification",
    "DeviceEvent",
    "Device",
    "BusInspection",
]
