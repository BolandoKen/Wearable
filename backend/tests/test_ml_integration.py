"""Real ML integration test using trained models and ml/test_images/."""

from pathlib import Path
import time
from typing import Generator

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app

TEST_IMAGES_DIR = REPO_ROOT / "ml" / "test_images"


@pytest.fixture
def real_ml_client(isolated_env) -> Generator[TestClient, None, None]:
    test_settings, TestingSessionLocal = isolated_env
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as tc:
        yield tc


def test_real_heic_classification_and_persistence(real_ml_client: TestClient) -> None:
    samples = [
        ("black_shirt.heic", "Tops", "tops"),
        ("grey_pants.heic", "Bottoms", "bottoms"),
        ("black_shoes.heic", "Shoes", "shoes"),
    ]

    for filename, expected_display, expected_ml in samples:
        image_path = TEST_IMAGES_DIR / filename
        assert image_path.exists(), f"Missing real test image: {image_path}"

        t0 = time.perf_counter()
        resp = real_ml_client.post(
            "/api/v1/garments/classify",
            files={"file": (filename, image_path.read_bytes(), "image/heic")},
        )
        elapsed_s = time.perf_counter() - t0
        assert resp.status_code == 200, resp.text
        data = resp.json()

        print(
            f"[REAL ML] {filename}: predicted={data['predicted_ml_category']} "
            f"({data['predicted_display_category']}), "
            f"confidence={data['confidence']:.4f}, "
            f"dim={data['embedding_dim']}, time={elapsed_s:.3f}s"
        )

        assert data["predicted_display_category"] == expected_display
        assert data["predicted_ml_category"] == expected_ml
        assert data["confidence"] > 0.90
        assert data["embedding_dim"] == 768

        # Confirm persistence reusing cached embedding
        create_resp = real_ml_client.post(
            "/api/v1/garments",
            json={
                "upload_id": data["upload_id"],
                "name": Path(filename).stem.replace("_", " ").title(),
                "display_category": data["predicted_display_category"],
            },
        )
        assert create_resp.status_code == 201
        created = create_resp.json()
        assert created["has_valid_embedding"] is True

    health = real_ml_client.get("/api/v1/health").json()
    assert health["ml_classifier_status"] == "ready"
