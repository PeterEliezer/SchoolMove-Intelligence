"""Registered hardware devices (ESP32 units) and their provisioning state.

A device is provisioned once with an administrator session or the deployment
provisioning key. The raw device token is returned a single time and only its
SHA-256 hash is stored, so a database leak does not expose working credentials.
"""

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.common import utcnow


class Device(Base):
    __tablename__ = "devices"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True)
    device_id: Mapped[str] = mapped_column(
        sa.String(100), unique=True, nullable=False, index=True
    )
    name: Mapped[str | None] = mapped_column(sa.String(100))
    bus_id: Mapped[int | None] = mapped_column(
        sa.ForeignKey("buses.id", ondelete="SET NULL"), nullable=True, index=True
    )
    token_hash: Mapped[str] = mapped_column(
        sa.String(64), unique=True, nullable=False, index=True
    )
    is_active: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=True)
    firmware_version: Mapped[str | None] = mapped_column(sa.String(40))
    last_seen_at: Mapped[sa.DateTime | None] = mapped_column(sa.DateTime, index=True)
    created_at: Mapped[sa.DateTime] = mapped_column(
        sa.DateTime, default=utcnow, nullable=False
    )

    bus: Mapped["Bus | None"] = relationship("Bus")
