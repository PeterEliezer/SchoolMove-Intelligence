"""Single API router mounted at /api."""

from fastapi import APIRouter

from app.api.auth import router as auth_router
from app.api.guardians import router as guardians_router
from app.api.health import router as health_router
from app.api.meta import router as meta_router
from app.api.students import router as students_router
from app.api.users import router as users_router

router = APIRouter(prefix="/api")
router.include_router(health_router)
router.include_router(meta_router)
router.include_router(auth_router)
router.include_router(users_router)
router.include_router(students_router)
router.include_router(guardians_router)
