"""replace fingerprint enrolments with RFID cards and add event idempotency

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-12-14 09:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b8c9d0e1f2a3"
down_revision: Union[str, None] = "a7b8c9d0e1f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "rfid_cards",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column("uid", sa.String(length=32), nullable=False),
        sa.Column("label", sa.String(length=100), nullable=True),
        sa.Column(
            "status",
            sa.Enum(
                "pending",
                "enrolled",
                "disabled",
                name="enrollmentstatus",
                native_enum=False,
                create_constraint=True,
                length=40,
            ),
            nullable=False,
        ),
        sa.Column("assigned_at", sa.DateTime(), nullable=True),
        sa.Column("disabled_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("rfid_cards", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_rfid_cards_student_id"), ["student_id"], unique=False)
        # The unique index is the single source of UID uniqueness on SQLite and
        # PostgreSQL; the ORM column uses unique=True, index=True to match it.
        batch_op.create_index(batch_op.f("ix_rfid_cards_uid"), ["uid"], unique=True)

    # Existing fingerprint rows cannot be reused as RFID UIDs. The old table is
    # removed after the new card table exists so deployments keep a clean audit.
    op.drop_table("fingerprint_enrollments")

    # Convert any old verification values before enforcing the new check.
    op.execute(
        "UPDATE boarding_events SET verification_method = 'rfid' "
        "WHERE verification_method = 'fingerprint'"
    )
    with op.batch_alter_table("boarding_events", schema=None) as batch_op:
        batch_op.add_column(sa.Column("client_event_id", sa.String(length=100), nullable=True))
        batch_op.drop_constraint("verificationmethod", type_="check")
        batch_op.create_check_constraint(
            "verificationmethod", "verification_method IN ('rfid', 'manual')"
        )
        batch_op.create_index(
            batch_op.f("ix_boarding_events_client_event_id"),
            ["client_event_id"],
            unique=True,
        )


def downgrade() -> None:
    with op.batch_alter_table("boarding_events", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_boarding_events_client_event_id"))
        batch_op.drop_constraint("verificationmethod", type_="check")
        batch_op.create_check_constraint(
            "verificationmethod", "verification_method IN ('fingerprint', 'manual')"
        )
        batch_op.drop_column("client_event_id")
    op.execute(
        "UPDATE boarding_events SET verification_method = 'fingerprint' "
        "WHERE verification_method = 'rfid'"
    )

    op.create_table(
        "fingerprint_enrollments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column("sensor_template_id", sa.String(length=100), nullable=False),
        sa.Column("sensor_device_id", sa.String(length=100), nullable=True),
        sa.Column(
            "status",
            sa.Enum(
                "pending",
                "enrolled",
                "disabled",
                name="enrollmentstatus",
                native_enum=False,
                create_constraint=True,
                length=40,
            ),
            nullable=False,
        ),
        sa.Column("enrolled_at", sa.DateTime(), nullable=True),
        sa.Column("disabled_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "sensor_template_id", "sensor_device_id", name="uq_template_per_device"
        ),
    )
    with op.batch_alter_table("fingerprint_enrollments", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_fingerprint_enrollments_sensor_template_id"),
            ["sensor_template_id"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_fingerprint_enrollments_student_id"),
            ["student_id"],
            unique=False,
        )

    op.drop_table("rfid_cards")
