"""Health check endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import Settings, get_settings
from backend.app.db.session import get_db
from backend.app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


def _build_health_response(db: Session, settings: Settings) -> HealthResponse:
    db.execute(text("SELECT 1"))
    storage_dir = settings.resolved_image_storage_dir()
    storage_dir.mkdir(parents=True, exist_ok=True)
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        database="connected",
        storage_dir_exists=storage_dir.exists(),
    )


@router.get("/health", response_model=HealthResponse, summary="Health check")
def health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    """Verify API and SQLite database connectivity."""
    return _build_health_response(db, settings)


@router.get(
    "/api/v1/health",
    response_model=HealthResponse,
    summary="Versioned health check",
)
def api_v1_health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    """Verify API v1 and SQLite database connectivity."""
    return _build_health_response(db, settings)
