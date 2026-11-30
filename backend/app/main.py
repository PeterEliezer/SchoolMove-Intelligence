"""FastAPI application entry point for SchoolMove Intelligence."""

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.api.health import health
from app.api.router import router as api_router
from app.core.config import Settings, get_settings
from app.core.logging import configure_logging, get_logger
from app.core.version import CURRENT_PHASE
from app.database.session import get_db

settings = get_settings()
configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(
        "Starting %s v%s (phase %s)", settings.app_name, settings.version, CURRENT_PHASE
    )
    logger.info("Database: %s", settings.database_url)
    yield
    logger.info("Application shutdown complete")


app = FastAPI(
    title=settings.app_name,
    description="Shared backend for administrator, driver, parent and hardware interfaces.",
    version=settings.version,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health", include_in_schema=False)
def root_health(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Convenience alias used by local smoke tests and uptime checks."""
    return health(db=db, settings=settings)
