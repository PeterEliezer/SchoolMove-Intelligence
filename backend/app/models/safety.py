"""Incidents, notifications, raw device events and end-of-trip inspections."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import (
    DeliveryStatus,
    DeviceProcessingStatus,
    IncidentStatus,
    IncidentType,
    NotificationType,
    sa_enum,
    utcnow,
)


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    trip_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("trips.id", ondelete="SET NULL"), nullable=True, index=True
    )
    bus_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    driver_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("drivers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    incident_type: Mapped[IncidentType] = mapped_column(sa_enum(IncidentType), nullable=False)
    description: Mapped[str] = mapped_column(sa.Text, nullable=False)
    latitude: Mapped[float | None] = mapped_column(sa.Float)
    longitude: Mapped[float | None] = mapped_column(sa.Float)
    reported_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False, index=True)
    status: Mapped[IncidentStatus] = mapped_column(
        sa_enum(IncidentStatus), nullable=False, default=IncidentStatus.OPEN
    )

    trip: Mapped["Trip | None"] = relationship("Trip", back_populates="incidents")
    bus: Mapped["Bus | None"] = relationship("Bus", back_populates="incidents")
    driver: Mapped["Driver | None"] = relationship("Driver", back_populates="incidents")


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    guardian_id: Mapped[int] = mapped_column(
        sa.ForeignKey("guardians.id", ondelete="CASCADE"), nullable=False, index=True
    )
    student_id: Mapped[int] = mapped_column(
        sa.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True
    )
    trip_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("trips.id", ondelete="SET NULL"), nullable=True, index=True
    )
    notification_type: Mapped[NotificationType] = mapped_column(
        sa_enum(NotificationType), nullable=False
    )
    message: Mapped[str] = mapped_column(sa.Text, nullable=False)
    created_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False, index=True)
    delivery_status: Mapped[DeliveryStatus] = mapped_column(
        sa_enum(DeliveryStatus), nullable=False, default=DeliveryStatus.PENDING
    )
    read_at: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime)

    guardian: Mapped["Guardian"] = relationship("Guardian", back_populates="notifications")
    student: Mapped["Student"] = relationship("Student", back_populates="notifications")
    trip: Mapped["Trip | None"] = relationship("Trip", back_populates="notifications")

    __table_args__ = (sa.Index("ix_notifications_guardian_created", "guardian_id", "created_at"),)


class DeviceEvent(Base):
    __tablename__ = "device_events"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    device_id: Mapped[str] = mapped_column(sa.String(100), nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(sa.String(80), nullable=False, index=True)
    payload: Mapped[dict | None] = mapped_column(sa.JSON)
    timestamp: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False, index=True)
    processing_status: Mapped[DeviceProcessingStatus] = mapped_column(
        sa_enum(DeviceProcessingStatus), nullable=False, default=DeviceProcessingStatus.RECEIVED
    )


class BusInspection(Base):
    __tablename__ = "bus_inspections"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    trip_id: Mapped[int] = mapped_column(
        sa.ForeignKey("trips.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    driver_id: Mapped[int] = mapped_column(
        sa.ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    passenger_reconciled: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=False)
    bus_physically_inspected: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=False)
    discrepancy_reported: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=False)
    notes: Mapped[str | None] = mapped_column(sa.Text)
    completed_at: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime)

    trip: Mapped["Trip"] = relationship("Trip", back_populates="inspection")
    driver: Mapped["Driver"] = relationship("Driver", back_populates="inspections")
