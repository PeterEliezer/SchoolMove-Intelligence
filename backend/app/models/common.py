"""Shared model helpers: timestamps and portable string enums."""

from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import Enum as SAEnum


def utcnow() -> datetime:
    """Naive UTC timestamp (SQLite stores naive datetimes consistently)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def sa_enum(enum_cls: type[Enum]) -> SAEnum:
    """Create a portable Enum column type storing enum *values*, not names."""
    return SAEnum(
        enum_cls,
        native_enum=False,
        values_callable=lambda enum_type: [member.value for member in enum_type],
        create_constraint=True,
        length=40,
    )


class UserRole(str, Enum):
    ADMIN = "admin"
    DRIVER = "driver"
    GUARDIAN = "guardian"


class PersonStatus(str, Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    SUSPENDED = "suspended"
    ARCHIVED = "archived"


class BusStatus(str, Enum):
    ACTIVE = "active"
    MAINTENANCE = "maintenance"
    INACTIVE = "inactive"


class RouteStatus(str, Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    ARCHIVED = "archived"


class AssignmentStatus(str, Enum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class TripType(str, Enum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    OTHER = "other"


class TripStatus(str, Enum):
    SCHEDULED = "scheduled"
    ACTIVE = "active"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    DELAYED = "delayed"


class EnrollmentStatus(str, Enum):
    PENDING = "pending"
    ENROLLED = "enrolled"
    DISABLED = "disabled"


class EventType(str, Enum):
    BOARDING = "boarding"
    EXITING = "exiting"


class VerificationMethod(str, Enum):
    FINGERPRINT = "fingerprint"
    MANUAL = "manual"


class EventStatus(str, Enum):
    RECORDED = "recorded"
    CORRECTED = "corrected"
    VOID = "void"


class GpsSource(str, Enum):
    DEVICE = "device"
    SIMULATION = "simulation"
    MANUAL = "manual"


class IncidentType(str, Enum):
    VEHICLE_BREAKDOWN = "vehicle_breakdown"
    DELAYED_TRIP = "delayed_trip"
    ACCIDENT = "accident"
    ROUTE_DEVIATION = "route_deviation"
    STUDENT_SAFETY_CONCERN = "student_safety_concern"
    HARDWARE_FAILURE = "hardware_failure"
    OTHER = "other"


class IncidentStatus(str, Enum):
    OPEN = "open"
    INVESTIGATING = "investigating"
    RESOLVED = "resolved"
    CLOSED = "closed"


class NotificationType(str, Enum):
    BOARDING = "boarding"
    EXITING = "exiting"
    TRIP_STARTED = "trip_started"
    DELAY = "delay"
    INCIDENT = "incident"
    TRIP_COMPLETED = "trip_completed"


class DeliveryStatus(str, Enum):
    PENDING = "pending"
    DELIVERED = "delivered"
    FAILED = "failed"
    SIMULATED = "simulated"


class DeviceProcessingStatus(str, Enum):
    RECEIVED = "received"
    PROCESSED = "processed"
    FAILED = "failed"
