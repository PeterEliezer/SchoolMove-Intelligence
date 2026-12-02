"""Flatten fingerprint enrolment relationships into API responses."""

from app.models.events import FingerprintEnrollment
from app.schemas.assignments import StudentBriefResponse
from app.schemas.fingerprints import FingerprintEnrollmentResponse


def enrollment_to_response(enrollment: FingerprintEnrollment) -> FingerprintEnrollmentResponse:
    return FingerprintEnrollmentResponse(
        id=enrollment.id,
        student_id=enrollment.student_id,
        sensor_template_id=enrollment.sensor_template_id,
        sensor_device_id=enrollment.sensor_device_id,
        status=enrollment.status,
        enrolled_at=enrollment.enrolled_at,
        disabled_at=enrollment.disabled_at,
        student=StudentBriefResponse.model_validate(enrollment.student),
    )
