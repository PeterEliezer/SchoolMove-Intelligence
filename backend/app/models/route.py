"""Routes, ordered stops and student transport assignments."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import AssignmentStatus, RouteStatus, sa_enum


class Route(Base):
    __tablename__ = "routes"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    name: Mapped[str] = mapped_column(sa.String(150), unique=True, nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(sa.Text)
    status: Mapped[RouteStatus] = mapped_column(
        sa_enum(RouteStatus), nullable=False, default=RouteStatus.ACTIVE
    )

    stops: Mapped[list["Stop"]] = relationship(
        "Stop", back_populates="route", cascade="all, delete-orphan"
    )
    student_assignments: Mapped[list["StudentTransportAssignment"]] = relationship(
        "StudentTransportAssignment", back_populates="route"
    )
    trips: Mapped[list["Trip"]] = relationship("Trip", back_populates="route")


class Stop(Base):
    __tablename__ = "stops"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    route_id: Mapped[int] = mapped_column(
        sa.ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(sa.String(150), nullable=False)
    latitude: Mapped[float] = mapped_column(sa.Float, nullable=False)
    longitude: Mapped[float] = mapped_column(sa.Float, nullable=False)
    sequence_number: Mapped[int] = mapped_column(sa.Integer, nullable=False)

    route: Mapped["Route"] = relationship("Route", back_populates="stops")
    pickup_assignments: Mapped[list["StudentTransportAssignment"]] = relationship(
        "StudentTransportAssignment",
        foreign_keys="StudentTransportAssignment.pickup_stop_id",
        back_populates="pickup_stop",
    )
    dropoff_assignments: Mapped[list["StudentTransportAssignment"]] = relationship(
        "StudentTransportAssignment",
        foreign_keys="StudentTransportAssignment.dropoff_stop_id",
        back_populates="dropoff_stop",
    )

    __table_args__ = (
        sa.UniqueConstraint("route_id", "sequence_number", name="uq_stop_route_sequence"),
        sa.CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_stop_latitude_range"),
        sa.CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_stop_longitude_range"),
    )


class StudentTransportAssignment(Base):
    __tablename__ = "student_transport_assignments"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(
        sa.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True
    )
    route_id: Mapped[int] = mapped_column(
        sa.ForeignKey("routes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bus_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    pickup_stop_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("stops.id", ondelete="SET NULL"), nullable=True
    )
    dropoff_stop_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("stops.id", ondelete="SET NULL"), nullable=True
    )
    effective_date: Mapped[sa.Date] = mapped_column(sa.Date, nullable=False, index=True)
    status: Mapped[AssignmentStatus] = mapped_column(
        sa_enum(AssignmentStatus), nullable=False, default=AssignmentStatus.ACTIVE
    )

    student: Mapped["Student"] = relationship("Student", back_populates="transport_assignments")
    route: Mapped["Route"] = relationship("Route", back_populates="student_assignments")
    bus: Mapped["Bus | None"] = relationship("Bus")
    pickup_stop: Mapped["Stop | None"] = relationship(
        "Stop", foreign_keys=[pickup_stop_id], back_populates="pickup_assignments"
    )
    dropoff_stop: Mapped["Stop | None"] = relationship(
        "Stop", foreign_keys=[dropoff_stop_id], back_populates="dropoff_assignments"
    )
