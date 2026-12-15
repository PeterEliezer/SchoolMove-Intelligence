"""Flatten RFID card relationships into API responses."""

from app.models.events import RfidCard
from app.schemas.rfid import RfidCardResponse


def card_to_response(card: RfidCard) -> RfidCardResponse:
    return RfidCardResponse(
        id=card.id,
        student_id=card.student_id,
        uid=card.uid,
        label=card.label,
        status=card.status,
        assigned_at=card.assigned_at,
        disabled_at=card.disabled_at,
        student=card.student,
    )
