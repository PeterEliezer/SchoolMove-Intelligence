"""Student transport assignment management with role-scoped reads."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.assignment_access import (
    assignment_query_for,
    get_visible_assignment,
    require_assignment_reader,
)
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.bus import Bus
from app.models.common import AssignmentStatus, UserRole
from app.models.route import Route, Stop, StudentTransportAssignment
from app.models.student import Student
from app.models.user import User
from app.schemas.assignments import (
    TransportAssignmentCreate,
    TransportAssignmentListResponse,
    TransportAssignmentResponse,
    TransportAssignmentUpdate,
)
from app.services.assignments import assignment_to_response

router = APIRouter(prefix="/transport-assignments", tags=["transport assignments"])

admin_only = require_roles(UserRole.ADMIN)


def _validate_references(
    db: Session,
    *,
    student_id: int,
    route_id: int,
    bus_id: int | None,
    pickup_stop_id: int | None,
    dropoff_stop_id: int | None,
) -> None:
    if db.get(Student, student_id) is None:
        raise HTTPException(status_code=422, detail="student_id must reference a student")
    if db.get(Route, route_id) is None:
        raise HTTPException(status_code=422, detail="route_id must reference a route")
    if bus_id is not None and db.get(Bus, bus_id) is None:
        raise HTTPException(status_code=422, detail="bus_id must reference a bus")

    for field_name, stop_id in (
        ("pickup_stop_id", pickup_stop_id),
        ("dropoff_stop_id", dropoff_stop_id),
    ):
        if stop_id is None:
            continue
        stop = db.get(Stop, stop_id)
        if stop is None:
            raise HTTPException(
                status_code=422, detail=f"{field_name} must reference a stop"
            )
        if stop.route_id != route_id:
            raise HTTPException(
                status_code=422, detail=f"{field_name} must belong to the selected route"
            )


def _ensure_unique_active(
    db: Session,
    *,
    student_id: int,
    route_id: int,
    effective_date: date,
    status_value: AssignmentStatus,
    exclude_id: int | None = None,
) -> None:
    if status_value is not AssignmentStatus.ACTIVE:
        return
    query = select(StudentTransportAssignment).where(
        StudentTransportAssignment.student_id == student_id,
        StudentTransportAssignment.route_id == route_id,
        StudentTransportAssignment.effective_date == effective_date,
        StudentTransportAssignment.status == AssignmentStatus.ACTIVE,
    )
    if exclude_id is not None:
        query = query.where(StudentTransportAssignment.id != exclude_id)
    if db.scalar(query) is not None:
        raise HTTPException(
            status_code=409,
            detail="An active assignment already exists for this student, route and date",
        )


@router.get(
    "",
    response_model=TransportAssignmentListResponse,
    summary="List student transport assignments (scoped by role)",
)
def list_assignments(
    q: str | None = Query(default=None, max_length=100),
    status_filter: AssignmentStatus | None = Query(default=None, alias="status"),
    student_id: int | None = Query(default=None, gt=0),
    route_id: int | None = Query(default=None, gt=0),
    bus_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_assignment_reader),
    db: Session = Depends(get_db),
) -> TransportAssignmentListResponse:
    query = assignment_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = (
            query.join(Student, Student.id == StudentTransportAssignment.student_id)
            .join(Route, Route.id == StudentTransportAssignment.route_id)
            .outerjoin(Bus, Bus.id == StudentTransportAssignment.bus_id)
            .where(
                or_(
                    Student.student_code.ilike(pattern),
                    Student.first_name.ilike(pattern),
                    Student.last_name.ilike(pattern),
                    Route.name.ilike(pattern),
                    Bus.registration_number.ilike(pattern),
                )
            )
        )
    if status_filter is not None:
        query = query.where(StudentTransportAssignment.status == status_filter)
    if student_id is not None:
        query = query.where(StudentTransportAssignment.student_id == student_id)
    if route_id is not None:
        query = query.where(StudentTransportAssignment.route_id == route_id)
    if bus_id is not None:
        query = query.where(StudentTransportAssignment.bus_id == bus_id)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    assignments = db.scalars(
        query.order_by(
            StudentTransportAssignment.effective_date.desc(),
            StudentTransportAssignment.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    ).all()
    return TransportAssignmentListResponse(
        items=[assignment_to_response(item) for item in assignments],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{assignment_id}",
    response_model=TransportAssignmentResponse,
    summary="Student transport assignment details",
)
def read_assignment(
    assignment_id: int,
    user: User = Depends(require_assignment_reader),
    db: Session = Depends(get_db),
) -> TransportAssignmentResponse:
    return assignment_to_response(get_visible_assignment(db, assignment_id, user))


@router.post(
    "",
    response_model=TransportAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Assign a student to transport (administrator only)",
)
def create_assignment(
    payload: TransportAssignmentCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> TransportAssignmentResponse:
    data = payload.model_dump()
    _validate_references(
        db,
        **{
            key: data[key]
            for key in (
                "student_id",
                "route_id",
                "bus_id",
                "pickup_stop_id",
                "dropoff_stop_id",
            )
        },
    )
    _ensure_unique_active(
        db,
        student_id=data["student_id"],
        route_id=data["route_id"],
        effective_date=data["effective_date"],
        status_value=data["status"],
    )

    assignment = StudentTransportAssignment(**data)
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return assignment_to_response(assignment)


@router.patch(
    "/{assignment_id}",
    response_model=TransportAssignmentResponse,
    summary="Update a transport assignment (administrator only)",
)
def update_assignment(
    assignment_id: int,
    payload: TransportAssignmentUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> TransportAssignmentResponse:
    assignment = db.get(StudentTransportAssignment, assignment_id)
    if assignment is None:
        raise HTTPException(
            status_code=404, detail="Student transport assignment not found"
        )

    changes = payload.model_dump(exclude_unset=True)
    target = {
        "student_id": assignment.student_id,
        "route_id": assignment.route_id,
        "bus_id": assignment.bus_id,
        "pickup_stop_id": assignment.pickup_stop_id,
        "dropoff_stop_id": assignment.dropoff_stop_id,
        "effective_date": assignment.effective_date,
        "status": assignment.status,
    }
    target.update(changes)
    _validate_references(db, **{key: target[key] for key in (
        "student_id", "route_id", "bus_id", "pickup_stop_id", "dropoff_stop_id"
    )})
    _ensure_unique_active(
        db,
        student_id=target["student_id"],
        route_id=target["route_id"],
        effective_date=target["effective_date"],
        status_value=target["status"],
        exclude_id=assignment_id,
    )

    for field, value in changes.items():
        setattr(assignment, field, value)
    db.commit()
    db.refresh(assignment)
    return assignment_to_response(assignment)


@router.delete(
    "/{assignment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a transport assignment (administrator only)",
)
def delete_assignment(
    assignment_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    assignment = db.get(StudentTransportAssignment, assignment_id)
    if assignment is None:
        raise HTTPException(
            status_code=404, detail="Student transport assignment not found"
        )
    db.delete(assignment)
    db.commit()
