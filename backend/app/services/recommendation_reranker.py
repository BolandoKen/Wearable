"""Diversity-aware and exploration-aware batch selection for outfit recommendations."""

from collections import Counter
from dataclasses import dataclass
from typing import Sequence

from backend.app.models.garment import Garment
from backend.app.services.ml_recommender import ScoredCandidate

GARMENT_REPEAT_PENALTY = 0.06
DIVERSITY_MAX_GARMENT_APPEARANCES = 2
DIVERSITY_WINDOW_SIZE = 4
COMPETITIVE_PERSONALIZED_DROP = 0.18
COMPETITIVE_BASE_DROP = 0.20


@dataclass(frozen=True)
class RankedCandidate:
    """Scored candidate outfit ready for diversity and exploration selection."""

    garments: tuple[Garment, ...]
    score: ScoredCandidate
    preference_score: float
    personalized_score: float
    combination_key: str
    garment_ids_override: tuple[str, ...] | None = None

    @property
    def garment_ids(self) -> tuple[str, ...]:
        if self.garment_ids_override is not None:
            return self.garment_ids_override
        return (self.garments[0].id, self.garments[1].id, self.garments[2].id)


@dataclass(frozen=True)
class RerankResult:
    """Selected batch of candidates plus exploration cycling indicator."""

    selected: list[RankedCandidate]
    exploration_cycled: bool


def _greedy_diverse_pick(
    pool: Sequence[RankedCandidate],
    needed: int,
    garment_counts: Counter[str],
    selected_keys: set[str],
    *,
    start_slot_index: int,
    preserve_first_unseen: bool,
) -> list[RankedCandidate]:
    """Select up to `needed` candidates using greedy per-garment repetition penalties."""
    remaining = [c for c in pool if c.combination_key not in selected_keys]
    picked: list[RankedCandidate] = []

    while remaining and len(picked) < needed:
        slot_index = start_slot_index + len(picked)

        # Preserve the strongest eligible candidate at slot 0 when requested.
        if slot_index == 0 and preserve_first_unseen:
            chosen = remaining[0]
        else:
            eligible = remaining
            if slot_index < DIVERSITY_WINDOW_SIZE:
                capped = [
                    c
                    for c in remaining
                    if all(
                        garment_counts[gid] < DIVERSITY_MAX_GARMENT_APPEARANCES
                        for gid in c.garment_ids
                    )
                ]
                if capped:
                    eligible = capped

            chosen = max(
                eligible,
                key=lambda c: (
                    c.personalized_score
                    - GARMENT_REPEAT_PENALTY
                    * sum(garment_counts[gid] for gid in c.garment_ids),
                    c.personalized_score,
                    c.score.combined_score,
                    c.score.compatibility_score,
                    c.score.ranking_score,
                ),
            )

        picked.append(chosen)
        selected_keys.add(chosen.combination_key)
        for gid in chosen.garment_ids:
            garment_counts[gid] += 1
        remaining = [c for c in remaining if c.combination_key != chosen.combination_key]

    return picked


def select_diverse_recommendations(
    scored_rows: Sequence[RankedCandidate],
    *,
    top_k: int,
    seen_keys: set[str] | None = None,
    recent_keys: set[str] | None = None,
    diversify: bool = True,
) -> RerankResult:
    """Select top_k outfits prioritizing unseen competitive items and garment diversity.

    Preserves original compatibility, base, preference, and personalized scores.
    """
    if not scored_rows or top_k <= 0:
        return RerankResult(selected=[], exploration_cycled=False)

    if not diversify and not seen_keys:
        return RerankResult(
            selected=list(scored_rows[:top_k]),
            exploration_cycled=False,
        )

    seen = seen_keys or set()
    recent = recent_keys or set()

    best_pers = max(r.personalized_score for r in scored_rows)
    best_base = max(r.score.combined_score for r in scored_rows)
    min_pers = best_pers - COMPETITIVE_PERSONALIZED_DROP
    min_base = best_base - COMPETITIVE_BASE_DROP

    def _is_competitive(candidate: RankedCandidate) -> bool:
        return (
            candidate.personalized_score >= min_pers
            and candidate.score.combined_score >= min_base
        )

    unseen_competitive = [
        r for r in scored_rows if r.combination_key not in seen and _is_competitive(r)
    ]
    seen_not_recent_competitive = [
        r
        for r in scored_rows
        if r.combination_key in seen
        and r.combination_key not in recent
        and _is_competitive(r)
    ]
    recent_competitive = [
        r
        for r in scored_rows
        if r.combination_key in seen
        and r.combination_key in recent
        and _is_competitive(r)
    ]
    non_competitive_unseen = [
        r
        for r in scored_rows
        if r.combination_key not in seen and not _is_competitive(r)
    ]
    non_competitive_seen = [
        r
        for r in scored_rows
        if r.combination_key in seen and not _is_competitive(r)
    ]

    garment_counts: Counter[str] = Counter()
    selected_keys: set[str] = set()
    selected: list[RankedCandidate] = []
    exploration_cycled = False

    if not diversify:
        tiers = [
            unseen_competitive,
            seen_not_recent_competitive,
            recent_competitive,
            non_competitive_unseen,
            non_competitive_seen,
        ]
        for idx, tier in enumerate(tiers):
            for row in tier:
                if len(selected) >= top_k:
                    break
                if row.combination_key in selected_keys:
                    continue
                if idx >= 1 and seen:
                    exploration_cycled = True
                selected.append(row)
                selected_keys.add(row.combination_key)
        return RerankResult(selected=selected, exploration_cycled=exploration_cycled)

    # Tier 1: Unseen competitive candidates
    if unseen_competitive:
        picked = _greedy_diverse_pick(
            unseen_competitive,
            top_k,
            garment_counts,
            selected_keys,
            start_slot_index=0,
            preserve_first_unseen=True,
        )
        selected.extend(picked)

    # Tier 2 & 3: Previously displayed competitive candidates (when unseen exhausted)
    if len(selected) < top_k and seen:
        if seen_not_recent_competitive or recent_competitive:
            exploration_cycled = True
        for tier in (seen_not_recent_competitive, recent_competitive):
            if len(selected) >= top_k:
                break
            if not tier:
                continue
            picked = _greedy_diverse_pick(
                tier,
                top_k - len(selected),
                garment_counts,
                selected_keys,
                start_slot_index=len(selected),
                preserve_first_unseen=(len(selected) == 0),
            )
            selected.extend(picked)

    # Final fallback only if total competitive outfits < top_k (very small wardrobes)
    if len(selected) < top_k:
        for tier in (non_competitive_unseen, non_competitive_seen):
            if len(selected) >= top_k:
                break
            if not tier:
                continue
            picked = _greedy_diverse_pick(
                tier,
                top_k - len(selected),
                garment_counts,
                selected_keys,
                start_slot_index=len(selected),
                preserve_first_unseen=(len(selected) == 0),
            )
            selected.extend(picked)

    return RerankResult(selected=selected, exploration_cycled=exploration_cycled)
