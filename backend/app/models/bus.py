"""Buses and bus-driver assignments."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import AssignmentStatus, BusStatus, sa_enum


class Bus(Base):
    __tablename__ = "buses"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    registration_number: Mapped[str] = mapped_column(
        sa.String(50), unique=True, nullable=False, index=True
    )
    name: Mapped[str | None] = mapped_column(sa.String(100))
    capacity: Mapped[int] = mapped_column(
        sa.Integer, nullable=False, default=40, info={"check": "capacity > 0"}
    )
    device_id: Mapped[str | None] = mapped_column(
        sa.String(100), unique=True, nullable=True, index=True
    )
    status: Mapped[BusStatus] = mapped_column(
        sa_enum(BusStatus), nullable=False, default=BusStatus.ACTIVE
    )

    driver_assignments: Mapped[list["BusDriverAssignment"]] = relationship(
        "BusDriverAssignment", back_populates="bus"
    )
    trips: Mapped[list["Trip"]] = relationship("Trip", back_populates="bus")
    positions: Mapped[list["GpsPosition"]] = relationship("GpsPosition", back_populates="bus")
    boarding_events: Mapped[list["BoardingEvent"]] = relationship(
        "BoardingEvent", back_populates="bus"
    )
    incidents: Mapped[list["Incident"]] = relationship("Incident", back_populates="bus")

    __table_args__ = (sa.CheckConstraint("capacity > 0", name="ck_buses_capacity_positive"),)


class BusDriverAssignment(Base):
    __tablename__ = "bus_driver_assignments"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    bus_id: Mapped[int] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    driver_id: Mapped[int] = mapped_column(
        sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    effective_date: Mapped[sa.Date] = mapped_column(sa.Date, nullable=False)
    status: Mapped[AssignmentStatus] = mapped_column(
        sa_enum(AssignmentStatus), nullable=False, default=AssignmentStatus.ACTIVE
    )

    bus: Mapped["Bus"] = relationship("Bus", back_populates="driver_assignments")
    driver: Mapped["Driver"] = relationship("Driver", back_populates="bus_assignments")

    __table_args__ = (
        sa.UniqueConstraint(
            "bus_id", "driver_id", "effective_date", name="uq_bus_driver_effective_date"
        ),
    )
