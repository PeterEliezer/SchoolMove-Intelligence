"""Authentication user model (one shared user table for all roles)."""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import UserRole, sa_enum, utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    username: Mapped[str] = mapped_column(sa.String(80), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(sa.String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        sa_enum(UserRole), nullable=False, default=UserRole.GUARDIAN
    )
    is_active: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=True)
    created_at: Mapped[sa.DateTime] = mapped_column(sa.DateTime, default=utcnow, nullable=False)

    guardian_profile: Mapped["Guardian | None"] = relationship(
        "Guardian", back_populates="user", uselist=False
    )
    driver_profile: Mapped["Driver | None"] = relationship(
        "Driver", back_populates="user", uselist=False
    )
