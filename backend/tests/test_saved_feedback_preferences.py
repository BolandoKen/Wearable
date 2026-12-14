"""Tests for saved outfits, outfit feedback, user preferences, and score invariance."""

from typing import Generator

from fastapi.testclient import TestClient
import numpy as np
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app
from backend.app.models import Garment, GarmentEmbedding
from backend.app.services.ml_recommender import (
    ScoredCandidate,
    get_outfit_recommendation_service,
)


class DeterministicScorer:
    status = "ready"
    device = "cpu"

    def score_candidates_chunked(self, embedding_triplets, batch_size: int = 256):
        results = []
        for top_e, bot_e, shoe_e in embedding_triplets:
            c = float(np.clip(abs(float(top_e[0]) + float(bot_e[0])), 0.0, 1.0))
            r = float(np.clip(abs(float(shoe_e[0])), 0.0, 1.0))
            results.append(
                ScoredCandidate(
                    compatibility_score=c,
                    ranking_score=r,
                    combined_score=0.6 * c + 0.4 * r,
                )
            )
        return results


def _add_garment(
    db: Session,
    gid: str,
    name: str,
    display_cat: str,
    ml_cat: str,
    val: float,
) -> None:
    g = Garment(
        id=gid,
        name=name,
        display_category=display_cat,
        ml_category=ml_cat,
        image_path=f"{gid}.jpg",
        image_hash=f"h-{gid}",
    )
    vec = np.full(768, val, dtype=np.float32)
    g.embedding = GarmentEmbedding(
        embedding_blob=vec.tobytes(),
        embedding_dim=768,
        dtype="float32",
        encoder_version="google/vit-base-patch16-224-in21k",
        image_hash=f"h-{gid}",
    )
    db.add(g)


@pytest.fixture
def full_client(
    isolated_env,
) -> Generator[tuple[TestClient, object], None, None]:
    test_settings, TestingSessionLocal = isolated_env
    scorer = DeterministicScorer()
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
    app.dependency_overrides[get_outfit_recommendation_service] = lambda: scorer

    with TestingSessionLocal() as db:
        _add_garment(db, "g-t1", "Oxford shirt", "Tops", "tops", 0.5)
        _add_garment(db, "g-t2", "Crewneck tee", "Tops", "tops", 0.2)
        _add_garment(db, "g-b1", "Denim jeans", "Bottoms", "bottoms", 0.3)
        _add_garment(db, "g-s1", "White sneakers", "Shoes", "shoes", 0.8)
        _add_garment(db, "g-s2", "Loafers", "Shoes", "shoes", 0.4)
        db.commit()

    with TestClient(app) as tc:
        yield tc, (test_settings, TestingSessionLocal, scorer)


def test_saved_outfits_lifecycle_and_constraints(full_client) -> None:
    tc, (test_settings, SessionLocal, scorer) = full_client

    # Generate 2*1*2 = 4 outfits
    gen = tc.post("/api/v1/recommendations/generate", json={"top_k": 4}).json()
    outfits = gen["items"]
    assert len(outfits) == 4

    # Save first and second outfits
    s1 = tc.post("/api/v1/saved-outfits", json={"outfit_id": outfits[0]["id"]})
    assert s1.status_code == 201
    s2 = tc.post("/api/v1/saved-outfits", json={"outfit_id": outfits[1]["id"]})
    assert s2.status_code == 201

    # Duplicate save rejected with 409
    dup = tc.post("/api/v1/saved-outfits", json={"outfit_id": outfits[0]["id"]})
    assert dup.status_code == 409

    # Invalid outfit ID rejected with 404
    bad = tc.post("/api/v1/saved-outfits", json={"outfit_id": "missing-outfit"})
    assert bad.status_code == 404

    # Count & pagination & sorting
    assert tc.get("/api/v1/saved-outfits/count").json()["count"] == 2
    page1 = tc.get("/api/v1/saved-outfits?sort=recent&offset=0&limit=1").json()
    assert page1["total"] == 2
    assert page1["has_more"] is True
    assert page1["items"][0]["outfit_id"] == outfits[1]["id"]

    oldest = tc.get("/api/v1/saved-outfits?sort=oldest&offset=0&limit=6").json()
    assert oldest["items"][0]["outfit_id"] == outfits[0]["id"]

    by_name = tc.get("/api/v1/saved-outfits?sort=name-asc&offset=0&limit=6").json()
    titles = [i["title"] for i in by_name["items"]]
    assert titles == sorted(titles, key=str.lower)

    # Regenerate recommendations -> saved outfits preserved
    tc.post("/api/v1/recommendations/generate", json={"top_k": 4})
    assert tc.get("/api/v1/saved-outfits/count").json()["count"] == 2

    # Delete a garment -> saved outfit remains with snapshot + scores_are_stale=True
    assert tc.delete("/api/v1/garments/g-t1").status_code == 204
    after_del = tc.get("/api/v1/saved-outfits?offset=0&limit=6").json()
    assert after_del["total"] == 2
    assert any(
        item["removed_from_wardrobe"]
        for saved in after_del["items"]
        for item in saved["items"]
    )

    # Remove saved outfit
    assert tc.delete(f"/api/v1/saved-outfits/{outfits[0]['id']}").status_code == 204
    assert tc.get("/api/v1/saved-outfits/count").json()["count"] == 1


def test_feedback_lifecycle_reset_and_score_invariance(full_client) -> None:
    tc, (test_settings, SessionLocal, scorer) = full_client

    gen_before = tc.post("/api/v1/recommendations/generate", json={"top_k": 4}).json()
    o1_id = gen_before["items"][0]["id"]
    o2_id = gen_before["items"][1]["id"]

    # Save o1 and set preferences before feedback reset test
    assert tc.post("/api/v1/saved-outfits", json={"outfit_id": o1_id}).status_code == 201
    assert (
        tc.put(
            "/api/v1/preferences",
            json={"styles": ["Minimal", "Casual"], "colors": ["Black", "White"]},
        ).status_code
        == 200
    )

    # Like o1, dislike o2, switch o2 to like, then remove o2 feedback
    assert (
        tc.put(f"/api/v1/feedback/{o1_id}", json={"feedback": "like"}).status_code
        == 200
    )
    assert (
        tc.put(f"/api/v1/feedback/{o2_id}", json={"feedback": "dislike"}).status_code
        == 200
    )
    assert (
        tc.put(f"/api/v1/feedback/{o2_id}", json={"feedback": "like"}).status_code
        == 200
    )
    assert tc.get("/api/v1/feedback/liked").json()["total"] == 2

    assert tc.delete(f"/api/v1/feedback/{o2_id}").status_code == 204
    # Idempotent delete
    assert tc.delete(f"/api/v1/feedback/{o2_id}").status_code == 204
    liked = tc.get("/api/v1/feedback/liked").json()
    assert liked["total"] == 1
    assert liked["items"][0]["outfit_id"] == o1_id

    # Base ML scores remain invariant despite preferences & feedback,
    # while liked o1 is excluded from new recommendations and unseen items
    # reflect active preference memory.
    gen_after = tc.post("/api/v1/recommendations/generate", json={"top_k": 4}).json()
    assert gen_after["excluded_feedback_count"] == 1
    assert all(item["id"] != o1_id for item in gen_after["items"])
    before_by_id = {i["id"]: i for i in gen_before["items"]}
    for item in gen_after["items"]:
        assert item["combined_score"] == pytest.approx(
            before_by_id[item["id"]]["combined_score"]
        )
        assert item["base_score"] == pytest.approx(
            before_by_id[item["id"]]["combined_score"]
        )
    assert any(abs(i["preference_score"]) > 0 for i in gen_after["items"])

    # Reset all feedback -> clears feedback while preserving garments, saved outfits, preferences
    reset_resp = tc.delete("/api/v1/feedback")
    assert reset_resp.status_code == 200
    assert reset_resp.json()["cleared_count"] == 1
    assert tc.get("/api/v1/feedback/liked").json()["total"] == 0
    assert tc.get("/api/v1/feedback").json()["total"] == 0

    # Baseline rankings and zero preference_score are restored after reset
    # (saved o1 remains excluded until unsaved)
    gen_reset = tc.post("/api/v1/recommendations/generate", json={"top_k": 4}).json()
    assert gen_reset["excluded_feedback_count"] == 1
    assert [i["id"] for i in gen_reset["items"]] == [
        i["id"] for i in gen_before["items"] if i["id"] != o1_id
    ]
    assert all(i["preference_score"] == 0.0 for i in gen_reset["items"])

    assert tc.get("/api/v1/garments/stats").json()["total_garments"] == 5
    assert tc.get("/api/v1/saved-outfits/count").json()["count"] == 1
    prefs = tc.get("/api/v1/preferences").json()
    assert prefs["styles"] == ["Minimal", "Casual"]
    assert prefs["colors"] == ["Black", "White"]

    # Unsaving o1 restores all 4 baseline outfits
    assert tc.delete(f"/api/v1/saved-outfits/{o1_id}").status_code == 204
    gen_restored = tc.post("/api/v1/recommendations/generate", json={"top_k": 4}).json()
    assert gen_restored["excluded_feedback_count"] == 0
    assert [i["id"] for i in gen_restored["items"]] == [
        i["id"] for i in gen_before["items"]
    ]


def test_preferences_validation_dedup_empty_and_restart(full_client) -> None:
    tc, (test_settings, SessionLocal, scorer) = full_client

    # Default empty installation
    initial = tc.get("/api/v1/preferences").json()
    assert initial["styles"] == []
    assert initial["colors"] == []

    # Invalid style/color rejected with 422
    bad_style = tc.put(
        "/api/v1/preferences", json={"styles": ["AvantGarde"], "colors": []}
    )
    assert bad_style.status_code == 422

    bad_color = tc.put(
        "/api/v1/preferences", json={"styles": [], "colors": ["NeonPink"]}
    )
    assert bad_color.status_code == 422

    # Duplicates deduplicated while preserving order
    saved = tc.put(
        "/api/v1/preferences",
        json={
            "styles": ["Minimal", "Casual", "Minimal"],
            "colors": ["Navy", "Black", "Navy"],
        },
    )
    assert saved.status_code == 200
    assert saved.json()["styles"] == ["Minimal", "Casual"]
    assert saved.json()["colors"] == ["Navy", "Black"]

    # Persistence across simulated backend restart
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
        reloaded = tc2.get("/api/v1/preferences").json()
        assert reloaded["styles"] == ["Minimal", "Casual"]
        assert reloaded["colors"] == ["Navy", "Black"]

        # Empty selections allowed
        cleared = tc2.put("/api/v1/preferences", json={"styles": [], "colors": []})
        assert cleared.status_code == 200
        assert cleared.json()["styles"] == []
        assert cleared.json()["colors"] == []
