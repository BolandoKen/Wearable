"""FastAPI application entrypoint for Wearable."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.core.config import get_settings
from backend.app.db.session import SessionLocal
from backend.app.routers.feedback import router as feedback_router
from backend.app.routers.garments import router as garments_router
from backend.app.routers.health import router as health_router
from backend.app.routers.preferences import router as preferences_router
from backend.app.routers.recommendations import router as recommendations_router
from backend.app.routers.saved_outfits import router as saved_outfits_router
from backend.app.services.heic_repair import repair_existing_heic_garments
from backend.app.services.ml_classifier import get_garment_inference_service
from backend.app.services.ml_recommender import get_outfit_recommendation_service
from backend.app.services.storage import LocalImageStorage


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure local storage directories exist and optionally warm up ML models."""
    settings = get_settings()
    storage_dir = settings.resolved_image_storage_dir()
    storage_dir.mkdir(parents=True, exist_ok=True)
    settings.resolved_temp_upload_dir().mkdir(parents=True, exist_ok=True)
    if settings.load_ml_on_startup:
        get_garment_inference_service().ensure_loaded()
        get_outfit_recommendation_service().ensure_loaded()

    try:
        with SessionLocal() as db:
            repair_existing_heic_garments(
                db,
                LocalImageStorage(
                    root_dir=storage_dir,
                    max_bytes=settings.max_upload_bytes,
                ),
                get_garment_inference_service(),
            )
    except Exception:
        # Avoid blocking startup if DB tables have not been migrated yet.
        pass
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Local backend API for Wearable AI digital wardrobe "
            "and outfit recommendations."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(garments_router)
    app.include_router(recommendations_router)
    app.include_router(saved_outfits_router)
    app.include_router(feedback_router)
    app.include_router(preferences_router)
    return app


app = create_app()
