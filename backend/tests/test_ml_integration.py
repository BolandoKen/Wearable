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

        # Verify HEIC upload was converted to browser-compatible JPEG
        img_resp = real_ml_client.get(created["image_url"])
        assert img_resp.status_code == 200
        assert img_resp.headers["content-type"].startswith("image/jpeg")

    health = real_ml_client.get("/api/v1/health").json()
    assert health["ml_classifier_status"] == "ready"


def test_heic_repair_migrates_legacy_records(isolated_env) -> None:
    from backend.app.repositories.garment_repository import GarmentRepository
    from backend.app.services.heic_repair import repair_existing_heic_garments
    from backend.app.services.ml_classifier import get_garment_inference_service
    from backend.app.services.storage import LocalImageStorage

    test_settings, TestingSessionLocal = isolated_env
    storage = LocalImageStorage(
        root_dir=test_settings.resolved_image_storage_dir(),
        max_bytes=test_settings.max_upload_bytes,
    )
    inference = get_garment_inference_service()

    heic_bytes = (TEST_IMAGES_DIR / "white_shirt.heic").read_bytes()
    stored = storage.save_image(heic_bytes, "image/heic")
    assert stored.relative_path.endswith(".heic")

    result = inference.classify_bytes(heic_bytes)

    with TestingSessionLocal() as db:
        repo = GarmentRepository(db)
        garment = repo.create_with_embedding(
            name="Legacy HEIC Shirt",
            display_category="Tops",
            ml_category="tops",
            predicted_display_category="Tops",
            predicted_ml_category="tops",
            classification_confidence=result.confidence,
            color=None,
            image_path=stored.relative_path,
            image_hash=stored.sha256_hash,
            embedding=result.embedding,
            encoder_version=result.encoder_version,
        )
        db.commit()
        garment_id = garment.id

        repaired = repair_existing_heic_garments(db, storage, inference)
        assert repaired == 1

        refreshed = repo.get_by_id(garment_id)
        assert refreshed is not None
        assert refreshed.image_path.endswith(".jpg")
        assert not (storage.root_dir / stored.relative_path).exists()
        assert (storage.root_dir / refreshed.image_path).exists()
        assert refreshed.embedding is not None
        assert refreshed.embedding.is_valid_for(refreshed, result.encoder_version)
