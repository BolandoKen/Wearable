"""Outfit generation, personalized ranking, and outfit retrieval API endpoints."""

from datetime import datetime, timezone
from itertools import islice, product

import anyio
from fastapi import APIRouter, Depends, HTTPException, Query, status
import numpy as np
from sqlalchemy.orm import Session

from backend.app.core.config import Settings, get_settings
from backend.app.db.session import get_db
from backend.app.models.outfit import Outfit, build_combination_key
from backend.app.repositories.feedback_repository import FeedbackRepository
from backend.app.repositories.outfit_repository import OutfitRepository
from backend.app.repositories.saved_outfit_repository import SavedOutfitRepository
from backend.app.routers._serializers import serialize_outfit_items
from backend.app.schemas.recommendation import (
    GenerateRecommendationsRequest,
    OutfitRecommendationResponse,
    RecommendationsListResponse,
)
from backend.app.services.ml_recommender import (
    OutfitRecommendationService,
    RecommendationModelInitError,
    ScoredCandidate,
    get_outfit_recommendation_service,
)
from backend.app.services.preference_memory import (
    compute_outfit_embedding,
    compute_personalized_score,
    score_preference_alignment,
)
from backend.app.services.recommendation_reranker import (
    RankedCandidate,
    select_diverse_recommendations,
)

router = APIRouter(prefix="/api/v1", tags=["recommendations"])


def _serialize_outfit(
    outfit: Outfit,
    *,
    rank: int | None = None,
    preference_score: float = 0.0,
    personalized_score: float | None = None,
    is_strongest_match: bool = False,
) -> OutfitRecommendationResponse:
    items = serialize_outfit_items(outfit)
    base_score = outfit.combined_score
    effective_personalized = (
        personalized_score
        if personalized_score is not None
        else (
            compute_personalized_score(base_score, preference_score)
            if base_score is not None
            else None
        )
    )
    return OutfitRecommendationResponse(
        id=outfit.id,
        combination_key=outfit.combination_key,
        rank=rank,
        title=outfit.title,
        compatibility_score=outfit.compatibility_score,
        ranking_score=outfit.ranking_score,
        combined_score=base_score,
        base_score=base_score,
        preference_score=preference_score,
        personalized_score=effective_personalized,
        is_strongest_match=is_strongest_match,
        items=items,
        created_at=outfit.created_at,
        updated_at=outfit.updated_at,
    )


def _compute_persisted_outfit_preference(
    outfit: Outfit,
    profile: np.ndarray,
    garment_embeddings: dict[str, np.ndarray],
) -> tuple[float, float | None]:
    base_score = outfit.combined_score
    if base_score is None:
        return 0.0, None

    vectors: list[np.ndarray] = []
    for item in sorted(outfit.items, key=lambda x: x.position):
        if item.garment_id is None:
            return 0.0, base_score
        vec = garment_embeddings.get(item.garment_id)
        if vec is None:
            return 0.0, base_score
        vectors.append(vec)

    if not vectors:
        return 0.0, base_score

    outfit_emb = compute_outfit_embedding(vectors)
    pref_score = score_preference_alignment(outfit_emb, profile)
    pers_score = compute_personalized_score(base_score, pref_score)
    return pref_score, pers_score


@router.post(
    "/recommendations/generate",
    response_model=RecommendationsListResponse,
    summary="Generate and rank outfits from persisted wardrobe embeddings",
)
async def generate_recommendations(
    payload: GenerateRecommendationsRequest | None = None,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    recommender: OutfitRecommendationService = Depends(
        get_outfit_recommendation_service
    ),
) -> RecommendationsListResponse:
    """Generate (Tops, Bottoms, Shoes) outfits and personalize rankings before top-k."""
    top_k = payload.top_k if payload is not None else 10
    repo = OutfitRepository(db)
    pool = repo.load_candidate_pool()

    now = datetime.now(timezone.utc)
    if pool.missing_categories:
        return RecommendationsListResponse(
            items=[],
            total_candidates=0,
            evaluated_candidates=0,
            truncated=False,
            missing_categories=pool.missing_categories,
            skipped_garment_ids=pool.skipped_garment_ids,
            generated_at=now,
        )

    total_candidates = len(pool.tops) * len(pool.bottoms) * len(pool.shoes)
    max_candidates = settings.max_recommendation_candidates
    truncated = total_candidates > max_candidates

    feedback_repo = FeedbackRepository(db)
    saved_repo = SavedOutfitRepository(db)
    excluded_keys = (
        feedback_repo.list_feedback_combination_keys()
        | saved_repo.list_saved_combination_keys()
    )
    profile = feedback_repo.compute_preference_profile()

    candidate_triplets: list[tuple] = []
    excluded_count = 0
    for top, bottom, shoe in islice(
        product(pool.tops, pool.bottoms, pool.shoes), max_candidates
    ):
        combo_key = build_combination_key(
            [top.garment.id, bottom.garment.id, shoe.garment.id]
        )
        if combo_key in excluded_keys:
            excluded_count += 1
            continue
        candidate_triplets.append((top, bottom, shoe))

    if not candidate_triplets:
        return RecommendationsListResponse(
            items=[],
            total_candidates=total_candidates,
            evaluated_candidates=0,
            excluded_feedback_count=excluded_count,
            truncated=truncated,
            missing_categories=[],
            skipped_garment_ids=pool.skipped_garment_ids,
            generated_at=now,
        )

    embedding_triplets = [
        (top.embedding, bottom.embedding, shoe.embedding)
        for top, bottom, shoe in candidate_triplets
    ]

    try:
        scores = await anyio.to_thread.run_sync(
            recommender.score_candidates_chunked,
            embedding_triplets,
            settings.recommendation_batch_size,
        )
    except RecommendationModelInitError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    scored_rows: list[RankedCandidate] = []
    for (top, bottom, shoe), score in zip(candidate_triplets, scores):
        combo_key = build_combination_key(
            [top.garment.id, bottom.garment.id, shoe.garment.id]
        )
        outfit_emb = compute_outfit_embedding(
            [top.embedding, bottom.embedding, shoe.embedding]
        )
        pref_score = score_preference_alignment(outfit_emb, profile)
        pers_score = compute_personalized_score(score.combined_score, pref_score)
        scored_rows.append(
            RankedCandidate(
                garments=(top.garment, bottom.garment, shoe.garment),
                score=score,
                preference_score=pref_score,
                personalized_score=pers_score,
                combination_key=combo_key,
            )
        )

    scored_rows.sort(
        key=lambda row: (
            -row.personalized_score,
            -row.score.combined_score,
            -row.score.compatibility_score,
            -row.score.ranking_score,
            row.combination_key,
        )
    )

    seen_keys = set(payload.seen_combination_keys) if payload is not None else set()
    recent_keys = (
        set(payload.recent_combination_keys) if payload is not None else set()
    )
    diversify = payload.diversify if payload is not None else True

    reranked = select_diverse_recommendations(
        scored_rows,
        top_k=top_k,
        seen_keys=seen_keys,
        recent_keys=recent_keys,
        diversify=diversify,
    )

    top_ranked_key = scored_rows[0].combination_key if scored_rows else None
    serialized: list[OutfitRecommendationResponse] = []
    for rank_idx, candidate in enumerate(reranked.selected, start=1):
        top_g, bottom_g, shoe_g = candidate.garments
        outfit = repo.upsert_scored_outfit(
            garments=candidate.garments,
            compatibility_score=candidate.score.compatibility_score,
            ranking_score=candidate.score.ranking_score,
            combined_score=candidate.score.combined_score,
            title=f"{top_g.name} · {bottom_g.name} · {shoe_g.name}",
        )
        serialized.append(
            _serialize_outfit(
                outfit,
                rank=rank_idx,
                preference_score=candidate.preference_score,
                personalized_score=candidate.personalized_score,
                is_strongest_match=(candidate.combination_key == top_ranked_key),
            )
        )

    db.commit()

    return RecommendationsListResponse(
        items=serialized,
        total_candidates=total_candidates,
        evaluated_candidates=len(candidate_triplets),
        excluded_feedback_count=excluded_count,
        exploration_cycled=reranked.exploration_cycled,
        truncated=truncated,
        missing_categories=[],
        skipped_garment_ids=pool.skipped_garment_ids,
        generated_at=now,
    )


@router.get(
    "/recommendations",
    response_model=RecommendationsListResponse,
    summary="Retrieve persisted ranked outfit recommendations",
)
def list_recommendations(
    top_k: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> RecommendationsListResponse:
    """Return currently valid persisted outfits ranked by adaptive preference memory."""
    repo = OutfitRepository(db)
    pool = repo.load_candidate_pool()
    now = datetime.now(timezone.utc)

    if pool.missing_categories:
        return RecommendationsListResponse(
            items=[],
            total_candidates=0,
            evaluated_candidates=0,
            truncated=False,
            missing_categories=pool.missing_categories,
            skipped_garment_ids=pool.skipped_garment_ids,
            generated_at=now,
        )

    total_candidates = len(pool.tops) * len(pool.bottoms) * len(pool.shoes)
    all_outfits = repo.list_valid_ranked_outfits(top_k=None)
    feedback_repo = FeedbackRepository(db)
    saved_repo = SavedOutfitRepository(db)
    excluded_keys = (
        feedback_repo.list_feedback_combination_keys()
        | saved_repo.list_saved_combination_keys()
    )
    profile = feedback_repo.compute_preference_profile()

    eligible_outfits = [
        outfit for outfit in all_outfits if outfit.combination_key not in excluded_keys
    ]
    excluded_count = len(all_outfits) - len(eligible_outfits)

    garment_embeddings = repo.load_garment_embeddings_for_outfits(eligible_outfits)

    ranked_items: list[tuple[Outfit, float, float]] = []
    for outfit in eligible_outfits:
        pref_score, pers_score = _compute_persisted_outfit_preference(
            outfit, profile, garment_embeddings
        )
        effective_pers = pers_score if pers_score is not None else 0.0
        ranked_items.append((outfit, pref_score, effective_pers))

    ranked_items.sort(
        key=lambda row: (
            -row[2],
            -(row[0].combined_score or 0.0),
            -(row[0].compatibility_score or 0.0),
            -(row[0].ranking_score or 0.0),
            row[0].combination_key,
        )
    )

    ranked_by_key: dict[str, tuple[Outfit, float, float]] = {}
    rerank_candidates: list[RankedCandidate] = []
    for outfit, pref_score, effective_pers in ranked_items:
        ranked_by_key[outfit.combination_key] = (outfit, pref_score, effective_pers)
        garment_id_tuple = tuple(
            item.garment_id or item.id for item in outfit.items
        )
        if len(garment_id_tuple) == 3:
            rerank_candidates.append(
                RankedCandidate(
                    garments=(),
                    score=ScoredCandidate(
                        compatibility_score=outfit.compatibility_score or 0.0,
                        ranking_score=outfit.ranking_score or 0.0,
                        combined_score=outfit.combined_score or 0.0,
                    ),
                    preference_score=pref_score,
                    personalized_score=effective_pers,
                    combination_key=outfit.combination_key,
                    garment_ids_override=garment_id_tuple,
                )
            )

    if len(rerank_candidates) == len(ranked_items) and rerank_candidates:
        reranked = select_diverse_recommendations(
            rerank_candidates,
            top_k=top_k,
            seen_keys=None,
            recent_keys=None,
            diversify=True,
        )
        selected = [ranked_by_key[c.combination_key] for c in reranked.selected]
    else:
        selected = ranked_items[:top_k]

    top_ranked_key = ranked_items[0][0].combination_key if ranked_items else None
    return RecommendationsListResponse(
        items=[
            _serialize_outfit(
                outfit,
                rank=idx,
                preference_score=pref_score,
                personalized_score=pers_score,
                is_strongest_match=(outfit.combination_key == top_ranked_key),
            )
            for idx, (outfit, pref_score, pers_score) in enumerate(
                selected, start=1
            )
        ],
        total_candidates=total_candidates,
        evaluated_candidates=len(selected),
        excluded_feedback_count=excluded_count,
        truncated=False,
        missing_categories=[],
        skipped_garment_ids=pool.skipped_garment_ids,
        generated_at=now,
    )


@router.get(
    "/outfits/{outfit_id}",
    response_model=OutfitRecommendationResponse,
    summary="Retrieve an outfit by ID",
)
def get_outfit(
    outfit_id: str,
    db: Session = Depends(get_db),
) -> OutfitRecommendationResponse:
    """Retrieve a single persisted outfit and its garment items/snapshots."""
    repo = OutfitRepository(db)
    outfit = repo.get_by_id(outfit_id)
    if outfit is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Outfit '{outfit_id}' not found.",
        )
    garment_embeddings = repo.load_garment_embeddings_for_outfits([outfit])
    profile = FeedbackRepository(db).compute_preference_profile()
    pref_score, pers_score = _compute_persisted_outfit_preference(
        outfit, profile, garment_embeddings
    )
    return _serialize_outfit(
        outfit,
        preference_score=pref_score,
        personalized_score=pers_score,
    )
