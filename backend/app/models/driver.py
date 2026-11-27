"""Driver profiles linked to authentication users."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import PersonStatus, sa_enum


class Driver(Base):
    __tablename__ = "drivers"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    driver_code: Mapped[str] = mapped_column(sa.String(50), unique=True, nullable=False, index=True)
    phone: Mapped[str] = mapped_column(sa.String(30), nullable=False)
    status: Mapped[PersonStatus] = mapped_column(
        sa_enum(PersonStatus), nullable=False, default=PersonStatus.ACTIVE
    )

    user: Mapped["User"] = relationship("User", back_populates="driver_profile")
    bus_assignments: Mapped[list["BusDriverAssignment"]] = relationship(
        "BusDriverAssignment", back_populates="driver"
    )
    trips: Mapped[list["Trip"]] = relationship("Trip", back_populates="driver")
    incidents: Mapped[list["Incident"]] = relationship("Incident", back_populates="driver")
    inspections: Mapped[list["BusInspection"]] = relationship(
        "BusInspection", back_populates="driver"
    )
