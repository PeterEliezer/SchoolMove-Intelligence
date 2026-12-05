"""Flatten notification relationships into API responses."""

from app.models.safety import Notification
from app.schemas.assignments import StudentBriefResponse
from app.schemas.notifications import (
    GuardianBriefResponse,
    NotificationResponse,
    NotificationTripBrief,
)


def notification_to_response(notification: Notification) -> NotificationResponse:
    trip = notification.trip
    return NotificationResponse(
        id=notification.id,
        guardian_id=notification.guardian_id,
        student_id=notification.student_id,
        trip_id=notification.trip_id,
        notification_type=notification.notification_type,
        message=notification.message,
        created_at=notification.created_at,
        delivery_status=notification.delivery_status,
        read_at=notification.read_at,
        guardian=GuardianBriefResponse.model_validate(notification.guardian),
        student=StudentBriefResponse.model_validate(notification.student),
        trip=(
            NotificationTripBrief(
                id=trip.id,
                route_name=trip.route.name if trip.route is not None else "",
                bus_registration_number=(
                    trip.bus.registration_number if trip.bus is not None else ""
                ),
                status=trip.status,
            )
            if trip is not None
            else None
        ),
    )
