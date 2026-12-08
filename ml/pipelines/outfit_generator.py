"""Outfit combination generation from classified wardrobe garments."""

from dataclasses import dataclass
from itertools import product
from typing import Sequence

import numpy as np

REQUIRED_OUTFIT_CATEGORIES = ("tops", "bottoms", "shoes")


@dataclass(frozen=True)
class GarmentItem:
    """Processed garment item ready for outfit generation and scoring."""

    id: str
    name: str
    image_path: str
    category: str
    confidence: float
    embedding: np.ndarray


@dataclass(frozen=True)
class OutfitGenerationResult:
    """Generated outfit candidates along with any missing required categories."""

    candidates: list[tuple[GarmentItem, ...]]
    missing_categories: list[str]
    category_counts: dict[str, int]


def generate_outfits(garments: Sequence[GarmentItem]) -> OutfitGenerationResult:
    """Generate all (top, bottom, shoes) combinations from available garments."""
    tops = [g for g in garments if g.category == "tops"]
    bottoms = [g for g in garments if g.category == "bottoms"]
    shoes = [g for g in garments if g.category == "shoes"]

    category_counts: dict[str, int] = {}
    for garment in garments:
        category_counts[garment.category] = category_counts.get(garment.category, 0) + 1

    missing: list[str] = []
    if not tops:
        missing.append("tops")
    if not bottoms:
        missing.append("bottoms")
    if not shoes:
        missing.append("shoes")

    candidates = list(product(tops, bottoms, shoes)) if not missing else []

    return OutfitGenerationResult(
        candidates=candidates,
        missing_categories=missing,
        category_counts=category_counts,
    )
