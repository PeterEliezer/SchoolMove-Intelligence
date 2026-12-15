"""Student records and transport assignments."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import AssignmentStatus, PersonStatus, sa_enum, utcnow


class Student(Base):
    __tablename__ = "students"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    student_code: Mapped[str] = mapped_column(
        sa.String(50), unique=True, nullable=False, index=True
    )
    first_name: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    class_name: Mapped[str | None] = mapped_column(sa.String(50))
    date_of_birth: Mapped[sa.Date | None] = mapped_column(sa.Date)
    status: Mapped[PersonStatus] = mapped_column(
        sa_enum(PersonStatus), nullable=False, default=PersonStatus.ACTIVE
    )
    created_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False)

    guardian_links: Mapped[list["StudentGuardian"]] = relationship(
        "StudentGuardian", back_populates="student", cascade="all, delete-orphan"
    )
    transport_assignments: Mapped[list["StudentTransportAssignment"]] = relationship(
        "StudentTransportAssignment", back_populates="student"
    )
    boarding_events: Mapped[list["BoardingEvent"]] = relationship(
        "BoardingEvent", back_populates="student"
    )
    rfid_cards: Mapped[list["RfidCard"]] = relationship(
        "RfidCard", back_populates="student", cascade="all, delete-orphan"
    )
    notifications: Mapped[list["Notification"]] = relationship(
        "Notification", back_populates="student"
    )
