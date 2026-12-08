"""Outfit scoring and descending ranking."""

from dataclasses import dataclass
from typing import Sequence

from ml.pipelines.compatibility_scorer import CompatibilityScorer
from ml.pipelines.outfit_generator import GarmentItem


@dataclass(frozen=True)
class RankedOutfit:
    """A scored outfit combination with its rank metadata."""

    rank: int
    garments: tuple[GarmentItem, ...]
    compatibility: float
    ranking: float
    score: float


def rank_outfits(
    candidates: Sequence[tuple[GarmentItem, ...]],
    scorer: CompatibilityScorer,
) -> list[RankedOutfit]:
    """Score all candidate outfits and sort them descending by combined score."""
    scored: list[tuple[tuple[GarmentItem, ...], float, float, float]] = []

    for outfit in candidates:
        result = scorer.score_embeddings([g.embedding for g in outfit])
        scored.append((outfit, result.compatibility, result.ranking, result.score))

    scored.sort(key=lambda item: item[3], reverse=True)

    return [
        RankedOutfit(
            rank=idx,
            garments=outfit,
            compatibility=compatibility,
            ranking=ranking,
            score=score,
        )
        for idx, (outfit, compatibility, ranking, score) in enumerate(scored, start=1)
    ]
