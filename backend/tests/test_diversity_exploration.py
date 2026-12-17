"""Regression tests for diversity-aware reranking and session exploration."""

from collections import Counter
from typing import Generator

from fastapi.testclient import TestClient
import numpy as np
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app
from backend.app.models import Garment, GarmentEmbedding, OutfitFeedback, SavedOutfit
from backend.app.models.outfit import build_combination_key
from backend.app.services.ml_recommender import (
    ScoredCandidate,
    get_outfit_recommendation_service,
)
from backend.app.services.recommendation_reranker import (
    DIVERSITY_MAX_GARMENT_APPEARANCES,
    RankedCandidate,
    select_diverse_recommendations,
)


class _StructuredScoreMockService:
    """Deterministic scoring service calibrated across 4x4x4 wardrobes."""

    status = "ready"
    device = "cpu"

    def score_candidates_chunked(
        self,
        embedding_triplets,
        batch_size: int = 256,
    ) -> list[ScoredCandidate]:
        results: list[ScoredCandidate] = []
        for top_emb, bottom_emb, shoe_emb in embedding_triplets:
            compat = float(np.clip(float(top_emb[0]) + float(bottom_emb[0]), 0.05, 0.99))
            rank_score = float(np.clip(float(shoe_emb[0]), 0.05, 0.99))
            results.append(
                ScoredCandidate(
                    compatibility_score=compat,
                    ranking_score=rank_score,
                    combined_score=0.6 * compat + 0.4 * rank_score,
                )
            )
        return results


def _seed_garment(
    db: Session,
    *,
    garment_id: str,
    name: str,
    display_category: str,
    ml_category: str,
    vec_val: float,
) -> Garment:
    g = Garment(
        id=garment_id,
        name=name,
        display_category=display_category,
        ml_category=ml_category,
        image_path=f"{garment_id}.jpg",
        image_hash=f"hash-{garment_id}",
    )
    vec = np.full(768, vec_val, dtype=np.float32)
    g.embedding = GarmentEmbedding(
        embedding_blob=vec.tobytes(),
        embedding_dim=768,
        dtype="float32",
        encoder_version="google/vit-base-patch16-224-in21k",
        image_hash=f"hash-{garment_id}",
    )
    db.add(g)
    return g


def _make_candidate(
    top_id: str,
    bottom_id: str,
    shoe_id: str,
    *,
    compat: float,
    rank: float,
    pref: float = 0.0,
) -> RankedCandidate:
    combined = 0.6 * compat + 0.4 * rank
    personalized = combined + 0.3 * pref
    garments = (
        Garment(
            id=top_id,
            name=top_id,
            display_category="Top",
            ml_category="tops",
            image_path=f"{top_id}.jpg",
            image_hash=top_id,
        ),
        Garment(
            id=bottom_id,
            name=bottom_id,
            display_category="Bottom",
            ml_category="bottoms",
            image_path=f"{bottom_id}.jpg",
            image_hash=bottom_id,
        ),
        Garment(
            id=shoe_id,
            name=shoe_id,
            display_category="Shoes",
            ml_category="shoes",
            image_path=f"{shoe_id}.jpg",
            image_hash=shoe_id,
        ),
    )
    return RankedCandidate(
        garments=garments,
        score=ScoredCandidate(
            compatibility_score=compat,
            ranking_score=rank,
            combined_score=combined,
        ),
        preference_score=pref,
        personalized_score=personalized,
        combination_key=build_combination_key([top_id, bottom_id, shoe_id]),
    )


@pytest.fixture
def diversity_client(
    isolated_env,
) -> Generator[tuple[TestClient, object], None, None]:
    test_settings, TestingSessionLocal = isolated_env
    mock_rec = _StructuredScoreMockService()
    app = create_app()

    def _override_db():
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_outfit_recommendation_service] = lambda: mock_rec

    with TestClient(app) as tc:
        yield tc, TestingSessionLocal


def test_reranker_preserves_top_candidate_and_caps_garment_repeats() -> None:
    # Build 12 candidates where t1+b1 dominates top-4 by raw score, alongside
    # competitive alternatives using t2/t3/b2/b3/s2/s3.
    candidates = [
        _make_candidate("t1", "b1", "s1", compat=0.92, rank=0.90),
        _make_candidate("t1", "b1", "s2", compat=0.91, rank=0.89),
        _make_candidate("t1", "b1", "s3", compat=0.90, rank=0.88),
        _make_candidate("t1", "b1", "s4", compat=0.89, rank=0.87),
        _make_candidate("t2", "b2", "s2", compat=0.87, rank=0.85),
        _make_candidate("t3", "b3", "s3", compat=0.86, rank=0.84),
        _make_candidate("t4", "b4", "s4", compat=0.85, rank=0.83),
    ]
    candidates.sort(key=lambda c: -c.personalized_score)

    result = select_diverse_recommendations(candidates, top_k=4, diversify=True)
    assert result.exploration_cycled is False
    assert len(result.selected) == 4
    # Slot 0 preserves the strongest eligible candidate
    assert result.selected[0].combination_key == candidates[0].combination_key

    # No garment exceeds max appearances in a 4-card batch when alternatives exist
    counts: Counter[str] = Counter()
    for chosen in result.selected:
        for gid in chosen.garment_ids:
            counts[gid] += 1
    assert max(counts.values()) <= DIVERSITY_MAX_GARMENT_APPEARANCES

    # Original scores remain untouched
    by_key = {c.combination_key: c for c in candidates}
    for chosen in result.selected:
        orig = by_key[chosen.combination_key]
        assert chosen.score.compatibility_score == orig.score.compatibility_score
        assert chosen.score.ranking_score == orig.score.ranking_score
        assert chosen.score.combined_score == orig.score.combined_score
        assert chosen.preference_score == orig.preference_score
        assert chosen.personalized_score == orig.personalized_score


def test_reranker_relaxes_gracefully_for_small_wardrobe_and_avoids_low_quality_novelty() -> None:
    # Small wardrobe: only 1 top x 2 bottoms x 2 shoes = 4 combos (t1 appears 4 times)
    small_pool = [
        _make_candidate("t1", "b1", "s1", compat=0.85, rank=0.85),
        _make_candidate("t1", "b1", "s2", compat=0.82, rank=0.82),
        _make_candidate("t1", "b2", "s1", compat=0.80, rank=0.80),
        _make_candidate("t1", "b2", "s2", compat=0.78, rank=0.78),
    ]
    res_small = select_diverse_recommendations(small_pool, top_k=4, diversify=True)
    assert len(res_small.selected) == 4

    # Large gap between competitive outfits (~0.88) and poor outfit (0.20):
    # even when competitive unseen outfits are seen, exploration should cycle back
    # to competitive combinations rather than elevating the 0.20 outfit.
    competitive = [
        _make_candidate("t1", "b1", "s1", compat=0.90, rank=0.90),
        _make_candidate("t2", "b2", "s2", compat=0.88, rank=0.88),
        _make_candidate("t3", "b3", "s3", compat=0.86, rank=0.86),
        _make_candidate("t4", "b4", "s4", compat=0.84, rank=0.84),
    ]
    low_quality = _make_candidate("t5", "b5", "s5", compat=0.20, rank=0.20)
    full_pool = [*competitive, low_quality]
    seen_all_competitive = {c.combination_key for c in competitive}

    res_cycled = select_diverse_recommendations(
        full_pool,
        top_k=4,
        seen_keys=seen_all_competitive,
        recent_keys={competitive[0].combination_key},
        diversify=True,
    )
    assert res_cycled.exploration_cycled is True
    assert low_quality.combination_key not in {
        c.combination_key for c in res_cycled.selected
    }


def test_api_ten_generations_explore_and_reset_restores_baseline(diversity_client) -> None:
    tc, SessionLocal = diversity_client

    with SessionLocal() as db:
        for i, val in enumerate([0.46, 0.44, 0.41, 0.39], start=1):
            _seed_garment(
                db,
                garment_id=f"t{i}",
                name=f"Top {i}",
                display_category="Tops",
                ml_category="tops",
                vec_val=val,
            )
            _seed_garment(
                db,
                garment_id=f"b{i}",
                name=f"Bottom {i}",
                display_category="Bottoms",
                ml_category="bottoms",
                vec_val=val - 0.02,
            )
            _seed_garment(
                db,
                garment_id=f"s{i}",
                name=f"Shoe {i}",
                display_category="Shoes",
                ml_category="shoes",
                vec_val=val + 0.35,
            )
        db.commit()

    # Initial baseline generation
    seen_keys: list[str] = []
    recent_keys: list[str] = []
    batches: list[list[str]] = []

    for _ in range(10):
        resp = tc.post(
            "/api/v1/recommendations/generate",
            json={
                "top_k": 4,
                "seen_combination_keys": seen_keys,
                "recent_combination_keys": recent_keys,
                "diversify": True,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert len(body["items"]) == 4

        if len(batches) == 0:
            assert body["items"][0]["is_strongest_match"] is True
        elif not body["exploration_cycled"]:
            assert body["items"][0]["is_strongest_match"] is False

        batch_keys = [item["combination_key"] for item in body["items"]]
        batches.append(batch_keys)
        recent_keys = batch_keys
        if body["exploration_cycled"]:
            seen_keys = list(batch_keys)
        else:
            seen_keys = list(dict.fromkeys([*seen_keys, *batch_keys]))

    # Consecutive batches should not be identical, and >= 20 unique outfits explored
    for idx in range(1, len(batches)):
        assert set(batches[idx]) != set(batches[idx - 1])

    unique_across_runs = {key for batch in batches for key in batch}
    assert len(unique_across_runs) >= 20

    # Like first baseline outfit & save second -> excluded from future exploration
    baseline = batches[0]
    gen_reset = tc.post(
        "/api/v1/recommendations/generate",
        json={"top_k": 4, "seen_combination_keys": [], "recent_combination_keys": []},
    )
    assert gen_reset.status_code == 200
    reset_items = gen_reset.json()["items"]
    assert [i["combination_key"] for i in reset_items] == baseline
    assert reset_items[0]["is_strongest_match"] is True

    liked_id = reset_items[0]["id"]
    saved_id = reset_items[1]["id"]
    liked_key = reset_items[0]["combination_key"]
    saved_key = reset_items[1]["combination_key"]

    assert tc.put(f"/api/v1/feedback/{liked_id}", json={"feedback": "like"}).status_code == 200
    assert tc.post("/api/v1/saved-outfits", json={"outfit_id": saved_id}).status_code == 201

    # GET /recommendations remains deterministic and excludes liked/saved combos
    listed1 = tc.get("/api/v1/recommendations?top_k=4").json()
    listed2 = tc.get("/api/v1/recommendations?top_k=4").json()
    assert [i["combination_key"] for i in listed1["items"]] == [
        i["combination_key"] for i in listed2["items"]
    ]
    assert listed1["items"][0]["is_strongest_match"] is True
    assert {i["combination_key"] for i in listed1["items"]}.isdisjoint({liked_key, saved_key})

    # Reset feedback -> saved outfit stays excluded, liked outfit returns once unsaved/no feedback,
    # and if we also unsave, full baseline restores
    assert tc.delete("/api/v1/feedback").status_code == 200
    after_reset = tc.post(
        "/api/v1/recommendations/generate",
        json={"top_k": 4, "seen_combination_keys": [], "recent_combination_keys": []},
    ).json()
    after_keys = [i["combination_key"] for i in after_reset["items"]]
    assert saved_key not in after_keys
    assert after_reset["excluded_feedback_count"] == 1

    assert tc.delete(f"/api/v1/saved-outfits/{saved_id}").status_code == 204
    restored = tc.post(
        "/api/v1/recommendations/generate",
        json={"top_k": 4, "seen_combination_keys": [], "recent_combination_keys": []},
    ).json()
    assert [i["combination_key"] for i in restored["items"]] == baseline
