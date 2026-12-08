"""Phase 4.6 tests reproducing Adaptive_Wardrobe_ViT_revised.ipynb (Phase 8)."""

from pathlib import Path
from typing import Generator

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app

TEST_IMAGES_DIR = REPO_ROOT / "ml" / "test_images"


@pytest.fixture
def phase46_client(isolated_env) -> Generator[TestClient, None, None]:
    test_settings, TestingSessionLocal = isolated_env
    app = create_app()

    def _override_db() -> Generator[Session, None, None]:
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

    with TestClient(app) as tc:
        yield tc


def _upload_all_8_test_images(tc: TestClient) -> dict[str, str]:
    garment_ids: dict[str, str] = {}
    for img_path in sorted(TEST_IMAGES_DIR.iterdir()):
        resp = tc.post(
            "/api/v1/garments/classify",
            files={"file": (img_path.name, img_path.read_bytes(), "image/heic")},
        )
        assert resp.status_code == 200, resp.text
        staged = resp.json()

        created = tc.post(
            "/api/v1/garments",
            json={
                "upload_id": staged["upload_id"],
                "name": img_path.stem,
                "display_category": staged["predicted_display_category"],
            },
        )
        assert created.status_code == 201, created.text
        garment_ids[img_path.stem] = created.json()["id"]
    return garment_ids


def test_reproduces_notebook_phase8_experiment_and_66_67_percent_rank_change(
    phase46_client: TestClient,
) -> None:
    """Reproduce Cells 196-202: like rank 2, dislike rank 3 -> 12/18 (66.67%) rank changes."""
    tc = phase46_client
    _upload_all_8_test_images(tc)

    baseline = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    baseline_items = baseline["items"]
    assert len(baseline_items) == 18

    original_rank_by_id = {item["id"]: item["rank"] for item in baseline_items}
    original_base_by_id = {item["id"]: item["base_score"] for item in baseline_items}

    # Cell 196: record_feedback(ranked_outfits[1], liked=True), record_feedback(ranked_outfits[2], liked=False)
    liked_id = baseline_items[1]["id"]
    disliked_id = baseline_items[2]["id"]

    assert tc.put(f"/api/v1/feedback/{liked_id}", json={"feedback": "like"}).status_code == 200
    assert tc.put(f"/api/v1/feedback/{disliked_id}", json={"feedback": "dislike"}).status_code == 200

    # Duplicate feedback must NOT accumulate unintended weight
    assert tc.put(f"/api/v1/feedback/{liked_id}", json={"feedback": "like"}).status_code == 200

    personalized = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    pers_items = personalized["items"]
    assert len(pers_items) == 18

    changed = sum(
        1 for item in pers_items if original_rank_by_id[item["id"]] != item["rank"]
    )
    change_rate = changed / len(pers_items)
    print(
        f"\n[PHASE 8 REPRO] changed={changed}/{len(pers_items)} "
        f"({change_rate * 100:.2f}%)"
    )

    assert changed == 12
    assert change_rate == pytest.approx(12 / 18, abs=1e-6)

    # Disliked rank-3 outfit drops to rank 9, matching Cell 198
    pers_by_id = {item["id"]: item for item in pers_items}
    assert pers_by_id[disliked_id]["rank"] == 9
    assert pers_by_id[disliked_id]["preference_score"] < 0
    assert pers_by_id[liked_id]["preference_score"] > 0

    # Base scores remain invariant
    for item in pers_items:
        assert item["base_score"] == pytest.approx(original_base_by_id[item["id"]])
        assert item["personalized_score"] == pytest.approx(
            item["base_score"] + 0.3 * item["preference_score"]
        )

    # Top-k personalization happens BEFORE slicing top_k
    top3 = tc.post("/api/v1/recommendations/generate", json={"top_k": 3}).json()["items"]
    assert [i["id"] for i in top3] == [i["id"] for i in pers_items[:3]]

    # Feedback reversal (dislike -> like, then delete) and reset restoring baseline
    assert tc.delete(f"/api/v1/feedback/{liked_id}").status_code == 204
    assert tc.delete(f"/api/v1/feedback/{disliked_id}").status_code == 204
    restored = tc.get("/api/v1/recommendations?top_k=18").json()["items"]
    assert [i["id"] for i in restored] == [i["id"] for i in baseline_items]
    assert all(i["preference_score"] == 0.0 for i in restored)


def test_deleted_garment_retains_feedback_embedding_and_unseen_influence(
    phase46_client: TestClient,
) -> None:
    """Feedback on an outfit with a later-deleted garment still influences unseen combinations."""
    tc = phase46_client
    garment_ids = _upload_all_8_test_images(tc)

    baseline = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()["items"]
    target_outfit = baseline[1]
    target_id = target_outfit["id"]

    # Like target outfit, then delete one garment not in all other outfits (e.g. grey_pants or red_pants)
    assert tc.put(f"/api/v1/feedback/{target_id}", json={"feedback": "like"}).status_code == 200
    victim_garment_id = target_outfit["items"][1]["garment_id"]
    assert victim_garment_id is not None
    assert tc.delete(f"/api/v1/garments/{victim_garment_id}").status_code == 204

    # Generate recommendations for remaining garments -> unseen outfits still receive non-zero preference_score
    remaining = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()["items"]
    assert len(remaining) > 0
    assert any(abs(item["preference_score"]) > 1e-4 for item in remaining)

    # Reset clears feedback even for outfits whose garment was deleted
    reset = tc.delete("/api/v1/feedback").json()
    assert reset["cleared_count"] == 1
    after_reset = tc.get("/api/v1/recommendations?top_k=18").json()["items"]
    assert all(item["preference_score"] == 0.0 for item in after_reset)
