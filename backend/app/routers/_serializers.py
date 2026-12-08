"""Shared outfit item serializer for recommendation, saved, and liked responses."""

from backend.app.models.outfit import Outfit
from backend.app.schemas.recommendation import OutfitGarmentItemResponse


def serialize_outfit_items(outfit: Outfit) -> list[OutfitGarmentItemResponse]:
    """Serialize outfit items ordered by position, handling deleted garments."""
    return [
        OutfitGarmentItemResponse(
            garment_id=item.garment_id,
            position=item.position,
            name=item.garment_name_snapshot,
            display_category=item.display_category_snapshot,
            ml_category=item.ml_category_snapshot,
            image_url=(
                f"/api/v1/garments/{item.garment_id}/image"
                if item.garment_id is not None
                else None
            ),
            removed_from_wardrobe=item.garment_id is None,
        )
        for item in sorted(outfit.items, key=lambda x: x.position)
    ]
