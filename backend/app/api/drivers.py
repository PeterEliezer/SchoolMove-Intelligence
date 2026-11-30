"""Driver management with an own-profile endpoint for driver users."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.fleet_access import (
    driver_profile_for,
    driver_query_for,
    get_visible_driver,
    require_driver_reader,
)
from app.core.dependencies import require_roles
from app.database.session import get_db
from app.models.common import PersonStatus, UserRole
from app.models.driver import Driver
from app.models.user import User
from app.schemas.fleet import DriverCreate, DriverListResponse, DriverResponse, DriverUpdate
from app.services.fleet import driver_to_response

router = APIRouter(prefix="/drivers", tags=["drivers"])

admin_only = require_roles(UserRole.ADMIN)


def _validate_user_link(
    db: Session, user_id: int | None, current_driver_id: int | None = None
) -> None:
    if user_id is None:
        return
    user = db.get(User, user_id)
    if user is None or user.role is not UserRole.DRIVER:
        raise HTTPException(
            status_code=422, detail="user_id must reference an existing driver account"
        )
    existing = db.scalar(select(Driver).where(Driver.user_id == user_id))
    if existing is not None and existing.id != current_driver_id:
        raise HTTPException(status_code=409, detail="This user already has a driver profile")


def _driver_by_code(db: Session, value: str) -> Driver | None:
    return db.scalar(select(Driver).where(Driver.driver_code == value))


@router.get("/me", response_model=DriverResponse, summary="Own driver profile")
def read_own_profile(
    user: User = Depends(require_driver_reader),
    db: Session = Depends(get_db),
) -> DriverResponse:
    driver = driver_profile_for(db, user)
    if driver is None:
        raise HTTPException(status_code=404, detail="No driver profile is linked to this account")
    return driver_to_response(driver)


@router.get("", response_model=DriverListResponse, summary="List drivers (scoped by role)")
def list_drivers(
    q: str | None = Query(default=None, max_length=100),
    status_filter: PersonStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_driver_reader),
    db: Session = Depends(get_db),
) -> DriverListResponse:
    query = driver_query_for(db, user)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(
            or_(Driver.driver_code.ilike(pattern), Driver.phone.ilike(pattern))
        )
    if status_filter is not None:
        query = query.where(Driver.status == status_filter)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    drivers = db.scalars(
        query.order_by(Driver.driver_code).limit(limit).offset(offset)
    ).all()
    return DriverListResponse(
        items=[driver_to_response(driver) for driver in drivers],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{driver_id}", response_model=DriverResponse, summary="Driver details")
def read_driver(
    driver_id: int,
    user: User = Depends(require_driver_reader),
    db: Session = Depends(get_db),
) -> DriverResponse:
    return driver_to_response(get_visible_driver(db, driver_id, user))


@router.post(
    "",
    response_model=DriverResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a driver (administrator only)",
)
def create_driver(
    payload: DriverCreate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> DriverResponse:
    _validate_user_link(db, payload.user_id)
    if _driver_by_code(db, payload.driver_code) is not None:
        raise HTTPException(status_code=409, detail="Driver code is already registered")

    driver = Driver(**payload.model_dump())
    db.add(driver)
    db.commit()
    db.refresh(driver)
    return driver_to_response(driver)


@router.patch(
    "/{driver_id}",
    response_model=DriverResponse,
    summary="Update a driver (administrator only)",
)
def update_driver(
    driver_id: int,
    payload: DriverUpdate,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> DriverResponse:
    driver = db.get(Driver, driver_id)
    if driver is None:
        raise HTTPException(status_code=404, detail="Driver not found")

    changes = payload.model_dump(exclude_unset=True)
    if "user_id" in changes:
        _validate_user_link(db, changes["user_id"], driver_id)
    new_code = changes.get("driver_code")
    if new_code and new_code != driver.driver_code:
        if _driver_by_code(db, new_code) is not None:
            raise HTTPException(status_code=409, detail="Driver code is already registered")
    for field, value in changes.items():
        setattr(driver, field, value)
    db.commit()
    db.refresh(driver)
    return driver_to_response(driver)


@router.delete(
    "/{driver_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a driver (administrator only)",
)
def delete_driver(
    driver_id: int,
    _admin: User = Depends(admin_only),
    db: Session = Depends(get_db),
) -> None:
    driver = db.get(Driver, driver_id)
    if driver is None:
        raise HTTPException(status_code=404, detail="Driver not found")
    try:
        db.delete(driver)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Driver is referenced by trips or inspections and cannot be deleted",
        ) from exc
