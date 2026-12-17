"""Category mappings matching frontend UI and trained ML model classes."""

from typing import Literal

DisplayCategory = Literal[
    "Tops",
    "Bottoms",
    "Shoes",
    "Outerwear",
    "Accessories",
]

MLCategory = Literal[
    "accessories",
    "all-body",
    "bags",
    "bottoms",
    "hats",
    "jewellery",
    "outerwear",
    "scarves",
    "shoes",
    "sunglasses",
    "tops",
]

DISPLAY_CATEGORIES: tuple[DisplayCategory, ...] = (
    "Tops",
    "Bottoms",
    "Shoes",
    "Outerwear",
    "Accessories",
)

DISPLAY_TO_ML: dict[str, MLCategory] = {
    "Tops": "tops",
    "Bottoms": "bottoms",
    "Shoes": "shoes",
    "Outerwear": "outerwear",
    "Accessories": "accessories",
}

ML_TO_DISPLAY: dict[str, DisplayCategory] = {
    "tops": "Tops",
    "bottoms": "Bottoms",
    "shoes": "Shoes",
    "outerwear": "Outerwear",
    "accessories": "Accessories",
    "all-body": "Tops",
    "bags": "Accessories",
    "hats": "Accessories",
    "jewellery": "Accessories",
    "scarves": "Accessories",
    "sunglasses": "Accessories",
}


def to_display_category(ml_category: str) -> DisplayCategory:
    """Map an 11-class ML category to a 5-class UI display category."""
    if ml_category not in ML_TO_DISPLAY:
        raise ValueError(f"Unsupported ML category: {ml_category}")
    return ML_TO_DISPLAY[ml_category]


def to_ml_category(display_category: str) -> MLCategory:
    """Map a UI display category to its canonical ML category."""
    if display_category not in DISPLAY_TO_ML:
        raise ValueError(f"Unsupported display category: {display_category}")
    return DISPLAY_TO_ML[display_category]


def aggregate_display_probabilities(
    ml_probabilities: dict[str, float],
) -> dict[DisplayCategory, float]:
    """Aggregate 11-class ML softmax probabilities into the 5 UI display categories."""
    aggregated: dict[DisplayCategory, float] = {cat: 0.0 for cat in DISPLAY_CATEGORIES}
    for ml_cat, prob in ml_probabilities.items():
        display_cat = ML_TO_DISPLAY.get(ml_cat)
        if display_cat is not None:
            aggregated[display_cat] += float(prob)
    return aggregated
