"""Health check endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import Settings, get_settings
from backend.app.db.session import get_db
from backend.app.schemas.health import HealthResponse
from backend.app.services.ml_classifier import (
    GarmentInferenceService,
    get_garment_inference_service,
)
from backend.app.services.ml_recommender import (
    OutfitRecommendationService,
    get_outfit_recommendation_service,
)

router = APIRouter(tags=["health"])


def _build_health_response(
    db: Session,
    settings: Settings,
    classifier: GarmentInferenceService,
    recommender: OutfitRecommendationService,
) -> HealthResponse:
    db.execute(text("SELECT 1"))
    storage_dir = settings.resolved_image_storage_dir()
    storage_dir.mkdir(parents=True, exist_ok=True)
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        database="connected",
        storage_dir_exists=storage_dir.exists(),
        ml_classifier_status=classifier.status,
        ml_device=classifier.device,
        ml_recommender_status=recommender.status,
        ml_recommender_device=recommender.device,
    )


@router.get("/health", response_model=HealthResponse, summary="Health check")
def health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    classifier: GarmentInferenceService = Depends(get_garment_inference_service),
    recommender: OutfitRecommendationService = Depends(
        get_outfit_recommendation_service
    ),
) -> HealthResponse:
    """Verify API, SQLite database, storage, and ML model readiness."""
    return _build_health_response(db, settings, classifier, recommender)


@router.get(
    "/api/v1/health",
    response_model=HealthResponse,
    summary="Versioned health check",
)
def api_v1_health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    classifier: GarmentInferenceService = Depends(get_garment_inference_service),
    recommender: OutfitRecommendationService = Depends(
        get_outfit_recommendation_service
    ),
) -> HealthResponse:
    """Verify API v1, SQLite database, storage, and ML model readiness."""
    return _build_health_response(db, settings, classifier, recommender)
