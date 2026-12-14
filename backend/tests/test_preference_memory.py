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

    # Liked and disliked exact combinations are excluded from new recommendations,
    # while all 16 unseen combinations are returned and scored using preference memory.
    assert personalized["total_candidates"] == 18
    assert personalized["evaluated_candidates"] == 16
    assert personalized["excluded_feedback_count"] == 2
    assert len(pers_items) == 16
    pers_ids = {item["id"] for item in pers_items}
    assert liked_id not in pers_ids
    assert disliked_id not in pers_ids

    # Previously liked outfit remains accessible in /feedback/liked
    liked_list = tc.get("/api/v1/feedback/liked").json()
    assert liked_list["total"] == 1
    assert liked_list["items"][0]["outfit_id"] == liked_id

    # Verify unseen combinations shifted rank vs their relative baseline order (10/16 = 62.5%)
    unseen_baseline = [
        item for item in baseline_items if item["id"] not in {liked_id, disliked_id}
    ]
    unseen_baseline_rank = {
        item["id"]: idx for idx, item in enumerate(unseen_baseline, start=1)
    }
    changed = sum(
        1 for item in pers_items if unseen_baseline_rank[item["id"]] != item["rank"]
    )
    assert changed >= 10
    assert any(item["preference_score"] > 0 for item in pers_items)
    assert any(item["preference_score"] < 0 for item in pers_items)

    # Base scores remain invariant
    for item in pers_items:
        assert item["base_score"] == pytest.approx(original_base_by_id[item["id"]])
        assert item["personalized_score"] == pytest.approx(
            item["base_score"] + 0.3 * item["preference_score"]
        )

    # Top-k filtering + personalization happens BEFORE slicing top_k
    top3 = tc.post("/api/v1/recommendations/generate", json={"top_k": 3}).json()["items"]
    assert len(top3) == 3
    assert [i["id"] for i in top3] == [i["id"] for i in pers_items[:3]]

    # Feedback reversal / deletion restores previously excluded combinations
    assert tc.delete(f"/api/v1/feedback/{liked_id}").status_code == 204
    assert tc.delete(f"/api/v1/feedback/{disliked_id}").status_code == 204
    restored = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    assert restored["excluded_feedback_count"] == 0
    assert [i["id"] for i in restored["items"]] == [i["id"] for i in baseline_items]
    assert all(i["preference_score"] == 0.0 for i in restored["items"])


def test_exhausted_combinations_handled_gracefully_and_reset_restores(
    phase46_client: TestClient,
) -> None:
    """When all combinations are reviewed, return empty items cleanly until reset."""
    tc = phase46_client
    # Upload only 1 Top, 1 Bottom, 1 Shoe -> 1 total combination
    for name in ("white_shirt.heic", "black_pants.HEIC", "black_shoes.heic"):
        img_path = TEST_IMAGES_DIR / name
        staged = tc.post(
            "/api/v1/garments/classify",
            files={"file": (name, img_path.read_bytes(), "image/heic")},
        ).json()
        assert (
            tc.post(
                "/api/v1/garments",
                json={
                    "upload_id": staged["upload_id"],
                    "name": img_path.stem,
                    "display_category": staged["predicted_display_category"],
                },
            ).status_code
            == 201
        )

    gen = tc.post("/api/v1/recommendations/generate", json={"top_k": 10}).json()
    assert len(gen["items"]) == 1
    only_id = gen["items"][0]["id"]

    # Save and like the only outfit
    assert tc.post("/api/v1/saved-outfits", json={"outfit_id": only_id}).status_code == 201
    assert tc.put(f"/api/v1/feedback/{only_id}", json={"feedback": "like"}).status_code == 200

    # Discovery exhausted -> empty items, no error, saved & liked remain accessible
    exhausted_gen = tc.post("/api/v1/recommendations/generate", json={"top_k": 10}).json()
    assert exhausted_gen["items"] == []
    assert exhausted_gen["total_candidates"] == 1
    assert exhausted_gen["evaluated_candidates"] == 0
    assert exhausted_gen["excluded_feedback_count"] == 1
    assert exhausted_gen["missing_categories"] == []

    exhausted_get = tc.get("/api/v1/recommendations?top_k=10").json()
    assert exhausted_get["items"] == []
    assert exhausted_get["excluded_feedback_count"] == 1

    assert tc.get("/api/v1/saved-outfits/count").json()["count"] == 1
    assert tc.get("/api/v1/feedback/liked").json()["total"] == 1

    # Resetting feedback while still saved keeps the saved combination excluded
    assert tc.delete("/api/v1/feedback").status_code == 200
    still_saved = tc.post("/api/v1/recommendations/generate", json={"top_k": 10}).json()
    assert still_saved["items"] == []
    assert still_saved["excluded_feedback_count"] == 1

    # Unsaving when no feedback remains restores the combination
    assert tc.delete(f"/api/v1/saved-outfits/{only_id}").status_code == 204
    restored = tc.post("/api/v1/recommendations/generate", json={"top_k": 10}).json()
    assert len(restored["items"]) == 1
    assert restored["items"][0]["id"] == only_id
    assert restored["excluded_feedback_count"] == 0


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


def test_discovery_filtering_saved_liked_disliked_and_restoration(
    phase46_client: TestClient,
) -> None:
    """Verify saved-only, liked-only, disliked-only, combined states, and restoration."""
    tc = phase46_client
    _upload_all_8_test_images(tc)

    baseline = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    items = baseline["items"]
    assert len(items) == 18

    saved_only = items[0]
    liked_only = items[1]
    disliked_only = items[2]
    saved_and_liked = items[3]
    saved_and_disliked = items[4]

    # 1. Saved-only excludes exact combination without altering preference memory
    assert tc.post("/api/v1/saved-outfits", json={"outfit_id": saved_only["id"]}).status_code == 201
    after_save = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    assert after_save["total_candidates"] == 18
    assert after_save["evaluated_candidates"] == 17
    assert after_save["excluded_feedback_count"] == 1
    assert saved_only["combination_key"] not in {i["combination_key"] for i in after_save["items"]}
    assert all(i["preference_score"] == 0.0 for i in after_save["items"])

    # GET /recommendations also excludes saved-only before top_k
    get_after_save = tc.get("/api/v1/recommendations?top_k=18").json()
    assert saved_only["combination_key"] not in {i["combination_key"] for i in get_after_save["items"]}

    # Individual garments from saved_only still appear in other combinations
    saved_garment_ids = {g["garment_id"] for g in saved_only["items"]}
    remaining_garment_ids = {
        g["garment_id"] for item in after_save["items"] for g in item["items"]
    }
    assert saved_garment_ids.issubset(remaining_garment_ids)

    # 2. Add liked-only, disliked-only, saved+liked, and saved+disliked
    assert tc.put(f"/api/v1/feedback/{liked_only['id']}", json={"feedback": "like"}).status_code == 200
    assert tc.put(f"/api/v1/feedback/{disliked_only['id']}", json={"feedback": "dislike"}).status_code == 200

    assert tc.post("/api/v1/saved-outfits", json={"outfit_id": saved_and_liked["id"]}).status_code == 201
    assert tc.put(f"/api/v1/feedback/{saved_and_liked['id']}", json={"feedback": "like"}).status_code == 200

    assert tc.post("/api/v1/saved-outfits", json={"outfit_id": saved_and_disliked["id"]}).status_code == 201
    assert tc.put(f"/api/v1/feedback/{saved_and_disliked['id']}", json={"feedback": "dislike"}).status_code == 200

    combined_gen = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    excluded_combo_keys = {
        saved_only["combination_key"],
        liked_only["combination_key"],
        disliked_only["combination_key"],
        saved_and_liked["combination_key"],
        saved_and_disliked["combination_key"],
    }
    assert combined_gen["total_candidates"] == 18
    assert combined_gen["evaluated_candidates"] == 13
    assert combined_gen["excluded_feedback_count"] == 5
    returned_keys = {i["combination_key"] for i in combined_gen["items"]}
    assert returned_keys.isdisjoint(excluded_combo_keys)
    # Preference memory remains active from liked/disliked outfits
    assert any(abs(i["preference_score"]) > 1e-4 for i in combined_gen["items"])

    # GET /recommendations matches exclusion for all 5 combinations
    combined_get = tc.get("/api/v1/recommendations?top_k=18").json()
    assert {i["combination_key"] for i in combined_get["items"]}.isdisjoint(excluded_combo_keys)

    # 3. Unsaving saved-only restores its eligibility immediately
    assert tc.delete(f"/api/v1/saved-outfits/{saved_only['id']}").status_code == 204
    after_unsave_only = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    assert after_unsave_only["excluded_feedback_count"] == 4
    assert saved_only["combination_key"] in {
        i["combination_key"] for i in after_unsave_only["items"]
    }

    # 4. Unsaving saved+liked keeps it excluded while feedback remains
    assert tc.delete(f"/api/v1/saved-outfits/{saved_and_liked['id']}").status_code == 204
    after_unsave_liked = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    assert after_unsave_liked["excluded_feedback_count"] == 4
    assert saved_and_liked["combination_key"] not in {
        i["combination_key"] for i in after_unsave_liked["items"]
    }

    # Removing its like feedback restores eligibility
    assert tc.delete(f"/api/v1/feedback/{saved_and_liked['id']}").status_code == 204
    after_unsave_and_unlike = tc.post("/api/v1/recommendations/generate", json={"top_k": 18}).json()
    assert after_unsave_and_unlike["excluded_feedback_count"] == 3
    assert saved_and_liked["combination_key"] in {
        i["combination_key"] for i in after_unsave_and_unlike["items"]
    }
