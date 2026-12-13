"""Application configuration loaded from environment variables / .env."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DATABASE_URL = f"sqlite:///{BACKEND_DIR.joinpath('schoolmove.db').as_posix()}"


class Settings(BaseSettings):
    """Typed application settings.

    Values can be overridden with environment variables or the root .env file.
    """

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "SchoolMove Intelligence API"
    environment: str = "development"
    version: str = "1.0.0"
    log_level: str = "INFO"
    database_url: str = DEFAULT_DATABASE_URL
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    cors_origin_regex: str = ""
    secret_key: str = "dev-only-secret-key-replace-before-deployment-0001"
    access_token_expire_minutes: int = 60

    # Hardware provisioning. An administrator session can always register a
    # device; setting this key additionally lets a device provision itself.
    # Leave it empty to require an administrator login.
    device_provisioning_key: str = ""
    # A device counts as connected while its last heartbeat is newer than this.
    device_heartbeat_timeout_seconds: int = 180
    # Suggested heartbeat cadence returned to firmware.
    device_heartbeat_interval_seconds: int = 30

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.lower().startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()
