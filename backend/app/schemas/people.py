"""Schemas for student and guardian management (Phase 4)."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.common import PersonStatus


class GuardianLinkResponse(BaseModel):
    """A guardian attached to a student, with the link metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    relationship_label: str | None = None
    is_primary: bool


class StudentSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    student_code: str
    first_name: str
    last_name: str
    class_name: str | None = None
    status: PersonStatus


class StudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    student_code: str
    first_name: str
    last_name: str
    class_name: str | None = None
    date_of_birth: date | None = None
    status: PersonStatus
    created_at: datetime
    guardians: list[GuardianLinkResponse] = []


class StudentCreate(BaseModel):
    student_code: str = Field(min_length=2, max_length=50)
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    class_name: str | None = Field(default=None, max_length=50)
    date_of_birth: date | None = None
    status: PersonStatus = PersonStatus.ACTIVE

    @field_validator("student_code")
    @classmethod
    def normalise_code(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("date_of_birth")
    @classmethod
    def not_in_future(cls, value: date | None) -> date | None:
        if value is not None and value > date.today():
            raise ValueError("date_of_birth cannot be in the future")
        return value


class StudentUpdate(BaseModel):
    student_code: str | None = Field(default=None, min_length=2, max_length=50)
    first_name: str | None = Field(default=None, min_length=1, max_length=100)
    last_name: str | None = Field(default=None, min_length=1, max_length=100)
    class_name: str | None = Field(default=None, max_length=50)
    date_of_birth: date | None = None
    status: PersonStatus | None = None

    @field_validator("student_code")
    @classmethod
    def normalise_code(cls, value: str | None) -> str | None:
        return value.strip().upper() if value is not None else None

    @field_validator("date_of_birth")
    @classmethod
    def not_in_future(cls, value: date | None) -> date | None:
        if value is not None and value > date.today():
            raise ValueError("date_of_birth cannot be in the future")
        return value


class GuardianResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int | None = None
    name: str
    phone: str
    email: str | None = None
    created_at: datetime
    students: list[StudentSummary] = []


class GuardianCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    phone: str = Field(min_length=3, max_length=30)
    email: str | None = Field(default=None, max_length=255)
    user_id: int | None = None


class GuardianUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    phone: str | None = Field(default=None, min_length=3, max_length=30)
    email: str | None = Field(default=None, max_length=255)
    user_id: int | None = None


class GuardianLinkCreate(BaseModel):
    guardian_id: int
    relationship_label: str | None = Field(default=None, max_length=50)
    is_primary: bool = False


class StudentListResponse(BaseModel):
    items: list[StudentResponse]
    total: int
    limit: int
    offset: int


class GuardianListResponse(BaseModel):
    items: list[GuardianResponse]
    total: int
    limit: int
    offset: int
