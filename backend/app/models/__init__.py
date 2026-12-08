"""Export all ORM models for SQLAlchemy and Alembic metadata discovery."""

from backend.app.models.garment import Garment, GarmentEmbedding
from backend.app.models.outfit import (
    Outfit,
    OutfitFeedback,
    OutfitItem,
    SavedOutfit,
    build_combination_key,
)
from backend.app.models.preferences import UserPreferences

__all__ = [
    "Garment",
    "GarmentEmbedding",
    "Outfit",
    "OutfitFeedback",
    "OutfitItem",
    "SavedOutfit",
    "UserPreferences",
    "build_combination_key",
]
