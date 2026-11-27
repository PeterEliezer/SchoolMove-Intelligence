"""Fingerprint metadata, boarding/exiting events and GPS positions.

Important: no raw fingerprint images are stored anywhere in this database.
Only the sensor's template ID and enrollment metadata are recorded.
"""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import (
    EnrollmentStatus,
    EventStatus,
    EventType,
    GpsSource,
    VerificationMethod,
    sa_enum,
    utcnow,
)


class FingerprintEnrollment(Base):
    __tablename__ = "fingerprint_enrollments"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(
        sa.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sensor_template_id: Mapped[str] = mapped_column(sa.String(100), nullable=False, index=True)
    sensor_device_id: Mapped[str | None] = mapped_column(sa.String(100), nullable=True)
    status: Mapped[EnrollmentStatus] = mapped_column(
        sa_enum(EnrollmentStatus), nullable=False, default=EnrollmentStatus.PENDING
    )
    enrolled_at: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime)
    disabled_at: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime)

    student: Mapped["Student"] = relationship("Student", back_populates="enrollments")

    __table_args__ = (
        sa.UniqueConstraint(
            "sensor_template_id", "sensor_device_id", name="uq_template_per_device"
        ),
    )


class BoardingEvent(Base):
    __tablename__ = "boarding_events"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(
        sa.ForeignKey("students.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    trip_id: Mapped[int] = mapped_column(
        sa.ForeignKey("trips.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bus_id: Mapped[int] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    event_type: Mapped[EventType] = mapped_column(sa_enum(EventType), nullable=False)
    event_timestamp: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False, index=True)
    latitude: Mapped[float | None] = mapped_column(sa.Float)
    longitude: Mapped[float | None] = mapped_column(sa.Float)
    verification_method: Mapped[VerificationMethod] = mapped_column(
        sa_enum(VerificationMethod), nullable=False, default=VerificationMethod.MANUAL
    )
    device_id: Mapped[str | None] = mapped_column(sa.String(100))
    status: Mapped[EventStatus] = mapped_column(
        sa_enum(EventStatus), nullable=False, default=EventStatus.RECORDED
    )

    student: Mapped["Student"] = relationship("Student", back_populates="boarding_events")
    trip: Mapped["Trip"] = relationship("Trip", back_populates="boarding_events")
    bus: Mapped["Bus"] = relationship("Bus", back_populates="boarding_events")

    # One valid boarding and one valid exiting record per student per trip.
    # Manual corrections should update/void the existing record, not create
    # unlimited duplicates.
    __table_args__ = (
        sa.UniqueConstraint(
            "student_id", "trip_id", "event_type", name="uq_student_trip_event_type"
        ),
        sa.CheckConstraint("latitude IS NULL OR latitude BETWEEN -90 AND 90", name="ck_event_latitude_range"),
        sa.CheckConstraint(
            "longitude IS NULL OR longitude BETWEEN -180 AND 180", name="ck_event_longitude_range"
        ),
    )


class GpsPosition(Base):
    __tablename__ = "gps_positions"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    bus_id: Mapped[int] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    trip_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("trips.id", ondelete="SET NULL"), nullable=True, index=True
    )
    latitude: Mapped[float] = mapped_column(sa.Float, nullable=False)
    longitude: Mapped[float] = mapped_column(sa.Float, nullable=False)
    recorded_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False, index=True)
    source: Mapped[GpsSource] = mapped_column(
        sa_enum(GpsSource), nullable=False, default=GpsSource.DEVICE
    )
    accuracy: Mapped[float | None] = mapped_column(sa.Float)

    bus: Mapped["Bus"] = relationship("Bus", back_populates="positions")
    trip: Mapped["Trip | None"] = relationship("Trip", back_populates="positions")

    __table_args__ = (
        sa.CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_gps_latitude_range"),
        sa.CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_gps_longitude_range"),
    )
