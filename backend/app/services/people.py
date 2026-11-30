"""Conversion helpers that flatten relationship data into API responses."""

from app.models.guardian import Guardian
from app.models.student import Student
from app.schemas.people import (
    GuardianLinkResponse,
    GuardianResponse,
    StudentResponse,
    StudentSummary,
)


def student_to_response(student: Student) -> StudentResponse:
    guardians = [
        GuardianLinkResponse(
            id=link.guardian.id,
            name=link.guardian.name,
            phone=link.guardian.phone,
            relationship_label=link.relationship_label,
            is_primary=link.is_primary,
        )
        for link in student.guardian_links
        if link.guardian is not None
    ]
    guardians.sort(key=lambda item: (not item.is_primary, item.name.lower()))
    return StudentResponse(
        id=student.id,
        student_code=student.student_code,
        first_name=student.first_name,
        last_name=student.last_name,
        class_name=student.class_name,
        date_of_birth=student.date_of_birth,
        status=student.status,
        created_at=student.created_at,
        guardians=guardians,
    )


def guardian_to_response(guardian: Guardian) -> GuardianResponse:
    students = [
        StudentSummary.model_validate(link.student)
        for link in guardian.student_links
        if link.student is not None
    ]
    students.sort(key=lambda item: item.student_code)
    return GuardianResponse(
        id=guardian.id,
        user_id=guardian.user_id,
        name=guardian.name,
        phone=guardian.phone,
        email=guardian.email,
        created_at=guardian.created_at,
        students=students,
    )
