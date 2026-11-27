"""Guardians and their link to students."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import utcnow


class Guardian(Base):
    __tablename__ = "guardians"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("users.id", ondelete="SET NULL"), unique=True, nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(sa.String(150), nullable=False)
    phone: Mapped[str] = mapped_column(sa.String(30), nullable=False)
    email: Mapped[str | None] = mapped_column(sa.String(255), nullable=True, index=True)
    created_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False)

    user: Mapped["User | None"] = relationship("User", back_populates="guardian_profile")
    student_links: Mapped[list["StudentGuardian"]] = relationship(
        "StudentGuardian", back_populates="guardian", cascade="all, delete-orphan"
    )
    notifications: Mapped[list["Notification"]] = relationship(
        "Notification", back_populates="guardian"
    )


class StudentGuardian(Base):
    __tablename__ = "student_guardians"

    student_id: Mapped[int] = mapped_column(
        sa.ForeignKey("students.id", ondelete="CASCADE"), primary_key=True
    )
    guardian_id: Mapped[int] = mapped_column(
        sa.ForeignKey("guardians.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    # Database column keeps the blueprint name; Python attribute avoids shadowing
    # SQLAlchemy's relationship() function.
    relationship_label: Mapped[str | None] = mapped_column("relationship", sa.String(50))
    is_primary: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=False)

    student: Mapped["Student"] = relationship("Student", back_populates="guardian_links")
    guardian: Mapped["Guardian"] = relationship("Guardian", back_populates="student_links")
