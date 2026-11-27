"""Trips: scheduled, active, completed, cancelled or delayed."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import TripStatus, TripType, sa_enum, utcnow


class Trip(Base):
    __tablename__ = "trips"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    route_id: Mapped[int] = mapped_column(
        sa.ForeignKey("routes.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    bus_id: Mapped[int] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    driver_id: Mapped[int] = mapped_column(
        sa.ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    trip_type: Mapped[TripType] = mapped_column(
        sa_enum(TripType), nullable=False, default=TripType.MORNING
    )
    scheduled_start: Mapped[sa.DateTime] = mapped_column(sa.DateTime, nullable=False, index=True)
    actual_start: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime)
    actual_end: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime)
    status: Mapped[TripStatus] = mapped_column(
        sa_enum(TripStatus), nullable=False, default=TripStatus.SCHEDULED, index=True
    )
    created_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False)

    route: Mapped["Route"] = relationship("Route", back_populates="trips")
    bus: Mapped["Bus"] = relationship("Bus", back_populates="trips")
    driver: Mapped["Driver"] = relationship("Driver", back_populates="trips")
    boarding_events: Mapped[list["BoardingEvent"]] = relationship(
        "BoardingEvent", back_populates="trip"
    )
    positions: Mapped[list["GpsPosition"]] = relationship("GpsPosition", back_populates="trip")
    incidents: Mapped[list["Incident"]] = relationship("Incident", back_populates="trip")
    notifications: Mapped[list["Notification"]] = relationship(
        "Notification", back_populates="trip"
    )
    inspection: Mapped["BusInspection | None"] = relationship(
        "BusInspection", back_populates="trip", uselist=False
    )
