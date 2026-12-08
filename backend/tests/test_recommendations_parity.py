"""End-to-end real ML integration & parity test against ml/test_images/."""

from pathlib import Path
import time
from typing import Generator

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app
from backend.app.services.ml_classifier import get_garment_inference_service
from backend.app.services.ml_recommender import get_outfit_recommendation_service
from ml.pipelines.inference_pipeline import WearableInferencePipeline

TEST_IMAGES_DIR = REPO_ROOT / "ml" / "test_images"


@pytest.fixture
def real_e2e_client(isolated_env) -> Generator[TestClient, None, None]:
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


def test_real_end_to_end_recommendation_parity(real_e2e_client: TestClient) -> None:
    image_paths = sorted(TEST_IMAGES_DIR.iterdir())
    assert len(image_paths) == 8

    # 1. Upload & classify all 8 real garments into DB
    for img_path in image_paths:
        resp = real_e2e_client.post(
            "/api/v1/garments/classify",
            files={"file": (img_path.name, img_path.read_bytes(), "image/heic")},
        )
        assert resp.status_code == 200, resp.text
        staged = resp.json()

        create_resp = real_e2e_client.post(
            "/api/v1/garments",
            json={
                "upload_id": staged["upload_id"],
                "name": img_path.stem,
                "display_category": staged["predicted_display_category"],
            },
        )
        assert create_resp.status_code == 201

    # 2. Ensure ViT classifier is NOT invoked during recommendation generation
    classifier_service = get_garment_inference_service()
    original_classify = classifier_service.classify_bytes
    original_extract = classifier_service.extract_embedding_bytes

    def _fail_if_vit_called(*_args, **_kwargs):
        raise AssertionError("ViT extraction must NOT run during recommendation generation!")

    classifier_service.classify_bytes = _fail_if_vit_called  # type: ignore[method-assign]
    classifier_service.extract_embedding_bytes = _fail_if_vit_called  # type: ignore[method-assign]

    try:
        recommender = get_outfit_recommendation_service()
        t_load_0 = time.perf_counter()
        recommender.ensure_loaded()
        model_load_s = time.perf_counter() - t_load_0

        t_rec_0 = time.perf_counter()
        rec_resp = real_e2e_client.post(
            "/api/v1/recommendations/generate",
            json={"top_k": 18},
        )
        rec_latency_s = time.perf_counter() - t_rec_0
        assert rec_resp.status_code == 200, rec_resp.text
        api_data = rec_resp.json()
    finally:
        classifier_service.classify_bytes = original_classify  # type: ignore[method-assign]
        classifier_service.extract_embedding_bytes = original_extract  # type: ignore[method-assign]

    assert api_data["total_candidates"] == 18
    assert api_data["evaluated_candidates"] == 18
    assert len(api_data["items"]) == 18

    # 3. Compare against local WearableInferencePipeline on the exact same 8 images
    local_pipeline = WearableInferencePipeline()
    local_report = local_pipeline.run(image_paths)
    assert len(local_report.ranked_outfits) == 18

    api_top = api_data["items"][0]
    local_top = local_report.ranked_outfits[0]

    api_top_names = [i["name"] for i in api_top["items"]]
    local_top_names = [g.name for g in local_top.garments]
    assert api_top_names == local_top_names

    compat_diff = abs(api_top["compatibility_score"] - local_top.compatibility)
    rank_diff = abs(api_top["ranking_score"] - local_top.ranking)
    combined_diff = abs(api_top["combined_score"] - local_top.score)

    print(
        f"\n[REAL E2E PARITY] garments=8, candidates={api_data['total_candidates']}, "
        f"top_outfit={api_top_names}"
    )
    print(
        f"[REAL E2E PARITY] compat={api_top['compatibility_score']:.6f} "
        f"(diff={compat_diff:.2e}), rank={api_top['ranking_score']:.6f} "
        f"(diff={rank_diff:.2e}), combined={api_top['combined_score']:.6f} "
        f"(diff={combined_diff:.2e})"
    )
    print(
        f"[REAL E2E PARITY] model_load={model_load_s:.3f}s, "
        f"recommendation_latency={rec_latency_s:.4f}s, ViT_reused_from_SQLite=True"
    )

    assert compat_diff < 1e-5
    assert rank_diff < 1e-5
    assert combined_diff < 1e-5
