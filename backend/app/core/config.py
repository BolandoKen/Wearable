"""Application configuration using environment variables."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Runtime settings configurable via environment variables or .env."""

    model_config = SettingsConfigDict(
        env_prefix="WEARABLE_",
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Wearable API"
    app_version: str = "0.1.0"
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'data' / 'wearable.db').as_posix()}"
    image_storage_dir: Path = BACKEND_DIR / "storage" / "images"
    temp_upload_dir: Path = BACKEND_DIR / "storage" / "tmp"
    temp_upload_ttl_seconds: int = 1800
    load_ml_on_startup: bool = False
    max_recommendation_candidates: int = 5000
    recommendation_batch_size: int = 256
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    max_upload_bytes: int = 10 * 1024 * 1024

    def resolved_image_storage_dir(self) -> Path:
        """Resolve storage directory relative to repository root when relative."""
        path = Path(self.image_storage_dir)
        if not path.is_absolute():
            path = (REPO_ROOT / path).resolve()
        return path

    def resolved_temp_upload_dir(self) -> Path:
        """Resolve temporary upload directory relative to repository root."""
        path = Path(self.temp_upload_dir)
        if not path.is_absolute():
            path = (REPO_ROOT / path).resolve()
        return path


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
