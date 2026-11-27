"""Single API router mounted at /api."""

from fastapi import APIRouter

from app.api.health import router as health_router
from app.api.meta import router as meta_router

router = APIRouter(prefix="/api")
router.include_router(health_router)
router.include_router(meta_router)
