"""FastAPI application entrypoint for Wearable."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.core.config import get_settings
from backend.app.routers.health import router as health_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure local image storage directory exists on startup."""
    settings = get_settings()
    settings.resolved_image_storage_dir().mkdir(parents=True, exist_ok=True)
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Local backend API foundation for Wearable AI digital wardrobe "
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
    return app


app = create_app()
