"""Single API router mounted at /api."""

from fastapi import APIRouter

from app.api.assignments import router as assignments_router
from app.api.auth import router as auth_router
from app.api.boarding import router as boarding_router
from app.api.buses import router as buses_router
from app.api.devices import router as devices_router
from app.api.drivers import router as drivers_router
from app.api.fingerprints import router as fingerprints_router
from app.api.gps import router as gps_router
from app.api.guardians import router as guardians_router
from app.api.health import router as health_router
from app.api.incidents import router as incidents_router
from app.api.inspections import router as inspections_router
from app.api.meta import router as meta_router
from app.api.notifications import router as notifications_router
from app.api.reports import router as reports_router
from app.api.routes import router as routes_router, stops_router
from app.api.students import router as students_router
from app.api.trips import router as trips_router
from app.api.users import router as users_router

router = APIRouter(prefix="/api")
router.include_router(health_router)
router.include_router(meta_router)
router.include_router(auth_router)
router.include_router(devices_router)
router.include_router(users_router)
router.include_router(students_router)
router.include_router(guardians_router)
router.include_router(assignments_router)
router.include_router(fingerprints_router)
router.include_router(boarding_router)
router.include_router(gps_router)
router.include_router(incidents_router)
router.include_router(inspections_router)
router.include_router(notifications_router)
router.include_router(reports_router)
router.include_router(buses_router)
router.include_router(drivers_router)
router.include_router(routes_router)
router.include_router(stops_router)
router.include_router(trips_router)
