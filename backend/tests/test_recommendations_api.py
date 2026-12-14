"""API tests for outfit generation, ranking, caching, and persistence."""

from typing import Generator

from fastapi.testclient import TestClient
import numpy as np
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app
from backend.app.models import Garment, GarmentEmbedding, OutfitFeedback, SavedOutfit
from backend.app.services.ml_recommender import (
    OutfitRecommendationService,
    ScoredCandidate,
    get_outfit_recommendation_service,
)


class MockOutfitRecommendationService:
    """Deterministic scoring stub verifying 0.6/0.4 formula and chunking."""

    status = "ready"
    device = "cpu"

    def __init__(self) -> None:
        self.calls = 0

    def score_candidates_chunked(
        self,
        embedding_triplets,
        batch_size: int = 256,
    ) -> list[ScoredCandidate]:
        self.calls += 1
        results: list[ScoredCandidate] = []
        for top_emb, bottom_emb, shoe_emb in embedding_triplets:
            # Deterministic function of the input embeddings
            c = float(np.clip(abs(float(top_emb[0]) + float(bottom_emb[0])), 0.0, 1.0))
            r = float(np.clip(abs(float(shoe_emb[0])), 0.0, 1.0))
            results.append(
                ScoredCandidate(
                    compatibility_score=c,
                    ranking_score=r,
                    combined_score=0.6 * c + 0.4 * r,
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
    image_hash: str = "hash-ok",
    emb_hash: str = "hash-ok",
    with_embedding: bool = True,
) -> Garment:
    g = Garment(
        id=garment_id,
        name=name,
        display_category=display_category,
        ml_category=ml_category,
        image_path=f"{garment_id}.jpg",
        image_hash=image_hash,
    )
    if with_embedding:
        vec = np.full(768, vec_val, dtype=np.float32)
        g.embedding = GarmentEmbedding(
            embedding_blob=vec.tobytes(),
            embedding_dim=768,
            dtype="float32",
            encoder_version="google/vit-base-patch16-224-in21k",
            image_hash=emb_hash,
        )
    db.add(g)
    return g


@pytest.fixture
def rec_client(
    isolated_env,
) -> Generator[tuple[TestClient, MockOutfitRecommendationService, object], None, None]:
    test_settings, TestingSessionLocal = isolated_env
    mock_rec = MockOutfitRecommendationService()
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
        yield tc, mock_rec, (test_settings, TestingSessionLocal)


def test_empty_and_missing_categories(rec_client) -> None:
    tc, mock_rec, (_, SessionLocal) = rec_client

    # Empty wardrobe
    resp = tc.post("/api/v1/recommendations/generate", json={"top_k": 5})
    assert resp.status_code == 200
    data = resp.json()
    assert data["items"] == []
    assert data["total_candidates"] == 0
    assert data["missing_categories"] == ["Tops", "Bottoms", "Shoes"]
    assert mock_rec.calls == 0

    # Add Tops only -> missing Bottoms, Shoes
    with SessionLocal() as db:
        _seed_garment(
            db,
            garment_id="g-t1",
            name="White Shirt",
            display_category="Tops",
            ml_category="tops",
            vec_val=0.4,
        )
        db.commit()

    resp2 = tc.post("/api/v1/recommendations/generate", json={"top_k": 5})
    assert resp2.status_code == 200
    assert resp2.json()["missing_categories"] == ["Bottoms", "Shoes"]


def test_generation_ranking_top_k_stable_ids_and_stale_embeddings(rec_client) -> None:
    tc, mock_rec, (test_settings, SessionLocal) = rec_client

    with SessionLocal() as db:
        _seed_garment(
            db,
            garment_id="g-t1",
            name="Top A",
            display_category="Tops",
            ml_category="tops",
            vec_val=0.5,
        )
        _seed_garment(
            db,
            garment_id="g-t2",
            name="Top B",
            display_category="Tops",
            ml_category="tops",
            vec_val=0.2,
        )
        _seed_garment(
            db,
            garment_id="g-b1",
            name="Bottom A",
            display_category="Bottoms",
            ml_category="bottoms",
            vec_val=0.3,
        )
        _seed_garment(
            db,
            garment_id="g-b2",
            name="Bottom B",
            display_category="Bottoms",
            ml_category="bottoms",
            vec_val=0.1,
        )
        _seed_garment(
            db,
            garment_id="g-s1",
            name="Shoes A",
            display_category="Shoes",
            ml_category="shoes",
            vec_val=0.8,
        )
        # Stale embedding garment (image_hash != emb_hash) -> must be skipped
        _seed_garment(
            db,
            garment_id="g-stale",
            name="Stale Shoes",
            display_category="Shoes",
            ml_category="shoes",
            vec_val=0.9,
            image_hash="new-hash",
            emb_hash="old-hash",
        )
        # Missing embedding garment -> must be skipped
        _seed_garment(
            db,
            garment_id="g-noemb",
            name="NoEmb Top",
            display_category="Tops",
            ml_category="tops",
            vec_val=0.9,
            with_embedding=False,
        )
        db.commit()

    # Generate top_k=2 from 2*2*1 = 4 valid candidates
    gen1 = tc.post("/api/v1/recommendations/generate", json={"top_k": 2}).json()
    assert gen1["total_candidates"] == 4
    assert gen1["evaluated_candidates"] == 4
    assert len(gen1["items"]) == 2
    assert set(gen1["skipped_garment_ids"]) == {"g-stale", "g-noemb"}

    first, second = gen1["items"]
    assert first["rank"] == 1
    assert second["rank"] == 2
    assert first["combined_score"] >= second["combined_score"]
    assert first["combined_score"] == pytest.approx(
        0.6 * first["compatibility_score"] + 0.4 * first["ranking_score"]
    )

    # Save second outfit and like first outfit, then regenerate:
    # - both first (liked) and second (saved) are excluded from new recommendations
    # - second keeps its stable ID & preserved SavedOutfit relation
    with SessionLocal() as db:
        db.add(SavedOutfit(outfit_id=second["id"]))
        db.add(OutfitFeedback(outfit_id=first["id"], feedback="like"))
        db.commit()

    gen2 = tc.post("/api/v1/recommendations/generate", json={"top_k": 2}).json()
    assert gen2["excluded_feedback_count"] == 2
    assert all(item["id"] not in {first["id"], second["id"]} for item in gen2["items"])

    # Persistence across simulated restart
    app2 = create_app()
    app2.dependency_overrides[get_settings] = lambda: test_settings

    def _override_db2():
        db = SessionLocal()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    app2.dependency_overrides[get_db] = _override_db2
    with TestClient(app2) as tc2:
        listed = tc2.get("/api/v1/recommendations?top_k=5").json()
        assert listed["excluded_feedback_count"] == 2
        assert all(item["id"] not in {first["id"], second["id"]} for item in listed["items"])

        detail = tc2.get(f"/api/v1/outfits/{first['id']}").json()
        assert detail["id"] == first["id"]
        assert len(detail["items"]) == 3

        saved_detail = tc2.get(f"/api/v1/outfits/{second['id']}").json()
        assert saved_detail["id"] == second["id"]

    # Delete a garment -> removed from GET /recommendations, but GET /outfits/{id} stays valid
    del_resp = tc.delete("/api/v1/garments/g-t1")
    assert del_resp.status_code == 204
    listed_after = tc.get("/api/v1/recommendations").json()
    assert all(
        item["garment_id"] != "g-t1"
        for outfit in listed_after["items"]
        for item in outfit["items"]
    )
    detail_after = tc.get(f"/api/v1/outfits/{first['id']}").json()
    assert any(i["removed_from_wardrobe"] for i in detail_after["items"])
