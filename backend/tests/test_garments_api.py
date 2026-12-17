"""API tests for garment classification, staging, CRUD, and data integrity."""

from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from pathlib import Path
from typing import Generator

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image, ImageDraw
import pytest
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.db.session import get_db
from backend.app.main import create_app
from backend.app.models import Garment, Outfit, OutfitItem, SavedOutfit
from backend.app.services.categories import aggregate_display_probabilities
from backend.app.services.ml_classifier import (
    ClassificationResult,
    GarmentInferenceService,
    InvalidImageError,
    get_garment_inference_service,
)


class MockGarmentInferenceService:
    """Lightweight deterministic inference stub for routine API tests."""

    status = "ready"
    device = "cpu"

    def __init__(self) -> None:
        self.classify_calls = 0
        self.extract_calls = 0

    def classify_bytes(self, content: bytes) -> ClassificationResult:
        GarmentInferenceService.decode_and_validate_image(content)
        self.classify_calls += 1
        vec = np.full(768, 1.0 / np.sqrt(768), dtype=np.float32)
        return ClassificationResult(
            embedding=vec,
            ml_category="tops",
            display_category="Tops",
            confidence=0.95,
            encoder_version="google/vit-base-patch16-224-in21k",
        )

    def extract_embedding_bytes(self, content: bytes) -> tuple[np.ndarray, str]:
        GarmentInferenceService.decode_and_validate_image(content)
        self.extract_calls += 1
        vec = np.full(768, 0.5 / np.sqrt(768), dtype=np.float32)
        return vec, "google/vit-base-patch16-224-in21k"


def _make_png_bytes(
    color: tuple[int, int, int] = (20, 40, 80),
    *,
    width: int = 64,
    height: int = 64,
    blank: bool = False,
) -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (width, height), color)
    if not blank:
        draw = ImageDraw.Draw(img)
        accent = tuple((c + 48) % 256 for c in color)
        draw.rectangle(
            [width // 4, height // 4, (width * 3) // 4, (height * 3) // 4],
            fill=accent,
        )
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture
def mock_inference() -> MockGarmentInferenceService:
    return MockGarmentInferenceService()


@pytest.fixture
def api_client(
    isolated_env, mock_inference: MockGarmentInferenceService
) -> Generator[TestClient, None, None]:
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
    app.dependency_overrides[get_garment_inference_service] = lambda: mock_inference

    with TestClient(app) as tc:
        yield tc


def test_classify_confirm_correction_and_persistence(
    api_client: TestClient,
    isolated_env,
    mock_inference: MockGarmentInferenceService,
) -> None:
    test_settings, TestingSessionLocal = isolated_env
    png_bytes = _make_png_bytes()

    # 1. Classify without creating a DB record
    resp = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("shirt.png", png_bytes, "image/png")},
    )
    assert resp.status_code == 200
    staged = resp.json()
    assert staged["predicted_display_category"] == "Tops"
    assert staged["predicted_ml_category"] == "tops"
    assert staged["embedding_dim"] == 768
    assert mock_inference.classify_calls == 1

    # Confirm no permanent garment exists yet
    assert api_client.get("/api/v1/garments").json()["total"] == 0

    # 2. Confirm with user-corrected category (Outerwear instead of Tops)
    create_resp = api_client.post(
        "/api/v1/garments",
        json={
            "upload_id": staged["upload_id"],
            "name": "Wool overshirt",
            "display_category": "Outerwear",
            "color": "Charcoal",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["display_category"] == "Outerwear"
    assert created["ml_category"] == "outerwear"
    assert created["predicted_display_category"] == "Tops"
    assert created["predicted_ml_category"] == "tops"
    assert created["classification_confidence"] == pytest.approx(0.95)
    assert created["has_valid_embedding"] is True

    # Temp files should be cleaned up
    assert list(test_settings.resolved_temp_upload_dir().glob("*.json")) == []

    # 3. Verify image retrieval
    img_resp = api_client.get(created["image_url"])
    assert img_resp.status_code == 200
    assert img_resp.content == png_bytes

    # 4. Simulate backend restart with a fresh app instance on the same DB
    app2 = create_app()
    app2.dependency_overrides[get_settings] = lambda: test_settings

    def _override_db2():
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    app2.dependency_overrides[get_db] = _override_db2
    with TestClient(app2) as client2:
        fetched = client2.get(f"/api/v1/garments/{created['id']}")
        assert fetched.status_code == 200
        assert fetched.json()["name"] == "Wool overshirt"


def test_upload_validation_and_expired_temp_upload(
    api_client: TestClient, isolated_env
) -> None:
    test_settings, _ = isolated_env

    # Invalid format
    bad_type = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("anim.gif", b"GIF89a", "image/gif")},
    )
    assert bad_type.status_code == 415

    # Corrupted image bytes with valid MIME
    corrupt = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("corrupt.jpg", b"not-a-jpeg", "image/jpeg")},
    )
    assert corrupt.status_code == 400

    # Oversized (> 10 MB)
    oversized = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("big.png", b"x" * (10 * 1024 * 1024 + 1), "image/png")},
    )
    assert oversized.status_code == 413

    # Expired upload ID -> 410 Gone
    staged = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("ok.png", _make_png_bytes(), "image/png")},
    ).json()
    meta_path = test_settings.resolved_temp_upload_dir() / f"{staged['upload_id']}.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta["expires_at"] = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    meta_path.write_text(json.dumps(meta), encoding="utf-8")

    expired_resp = api_client.post(
        "/api/v1/garments",
        json={
            "upload_id": staged["upload_id"],
            "name": "Expired item",
            "display_category": "Tops",
        },
    )
    assert expired_resp.status_code == 410


def test_list_search_filter_sort_pagination_and_stats(
    api_client: TestClient,
) -> None:
    items_to_create = [
        ("Oxford shirt", "Tops", "White"),
        ("Denim jeans", "Bottoms", "Blue"),
        ("Canvas sneakers", "Shoes", "White"),
    ]
    for name, cat, color in items_to_create:
        staged = api_client.post(
            "/api/v1/garments/classify",
            files={"file": (f"{name}.png", _make_png_bytes(), "image/png")},
        ).json()
        resp = api_client.post(
            "/api/v1/garments",
            json={
                "upload_id": staged["upload_id"],
                "name": name,
                "display_category": cat,
                "color": color,
            },
        )
        assert resp.status_code == 201

    # Stats
    stats = api_client.get("/api/v1/garments/stats").json()
    assert stats["total_garments"] == 3
    counts_by_cat = {c["label"]: c["count"] for c in stats["categories"]}
    assert counts_by_cat == {
        "Tops": 1,
        "Bottoms": 1,
        "Shoes": 1,
        "Outerwear": 0,
        "Accessories": 0,
    }

    # Search by color
    white_items = api_client.get("/api/v1/garments?search=white").json()
    assert white_items["total"] == 2

    # Category filter + sort name-asc + pagination
    page1 = api_client.get("/api/v1/garments?sort=name-asc&page=1&page_size=2").json()
    assert page1["total"] == 3
    assert page1["total_pages"] == 2
    assert [i["name"] for i in page1["items"]] == ["Canvas sneakers", "Denim jeans"]

    page2 = api_client.get("/api/v1/garments?sort=name-asc&page=2&page_size=2").json()
    assert [i["name"] for i in page2["items"]] == ["Oxford shirt"]


def test_metadata_update_image_replacement_and_delete(
    api_client: TestClient,
    isolated_env,
    mock_inference: MockGarmentInferenceService,
) -> None:
    test_settings, TestingSessionLocal = isolated_env
    staged = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("tee.png", _make_png_bytes((10, 10, 10)), "image/png")},
    ).json()
    created = api_client.post(
        "/api/v1/garments",
        json={
            "upload_id": staged["upload_id"],
            "name": "Basic tee",
            "display_category": "Tops",
        },
    ).json()
    garment_id = created["id"]
    old_hash = created["image_hash"]

    # Metadata-only PATCH must NOT invoke ML extraction
    extract_before = mock_inference.extract_calls
    patch_resp = api_client.patch(
        f"/api/v1/garments/{garment_id}",
        json={"name": "Heavyweight tee", "color": "Black"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["name"] == "Heavyweight tee"
    assert mock_inference.extract_calls == extract_before

    # Replace image -> updates hash, invokes embedding extraction, deletes old image
    new_png = _make_png_bytes((200, 200, 200))
    replace_resp = api_client.put(
        f"/api/v1/garments/{garment_id}/image",
        files={"file": ("tee_v2.png", new_png, "image/png")},
    )
    assert replace_resp.status_code == 200
    assert replace_resp.json()["image_hash"] != old_hash
    assert mock_inference.extract_calls == extract_before + 1
    assert len(list(test_settings.resolved_image_storage_dir().glob("*.png"))) == 1

    # Link garment to a SavedOutfit, then delete garment -> snapshot preserved
    with TestingSessionLocal() as db:
        outfit = Outfit(id="o-snap", combination_key=garment_id, title="Snap test")
        db.add(outfit)
        db.flush()
        db.add(
            OutfitItem(
                outfit_id=outfit.id,
                garment_id=garment_id,
                position=0,
                garment_name_snapshot="Heavyweight tee",
                display_category_snapshot="Tops",
                ml_category_snapshot="tops",
            )
        )
        db.add(SavedOutfit(outfit_id=outfit.id))
        db.commit()

    del_resp = api_client.delete(f"/api/v1/garments/{garment_id}")
    assert del_resp.status_code == 204
    assert list(test_settings.resolved_image_storage_dir().glob("*.png")) == []

    with TestingSessionLocal() as db:
        saved = db.query(SavedOutfit).filter_by(outfit_id="o-snap").one()
        assert saved.outfit.items[0].garment_id is None
        assert saved.outfit.items[0].garment_name_snapshot == "Heavyweight tee"


def test_orphaned_file_cleanup_on_db_failure(
    isolated_env, mock_inference: MockGarmentInferenceService
) -> None:
    test_settings, TestingSessionLocal = isolated_env
    app = create_app()

    # Classify normally
    def _override_db_ok():
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_db_ok
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_garment_inference_service] = lambda: mock_inference

    with TestClient(app) as tc:
        staged = tc.post(
            "/api/v1/garments/classify",
            files={"file": ("fail.png", _make_png_bytes(), "image/png")},
        ).json()

    # Force DB commit failure on POST /garments
    class BrokenSession:
        def add(self, _obj):
            pass

        def flush(self):
            pass

        def commit(self):
            raise RuntimeError("Simulated DB failure")

        def rollback(self):
            pass

        def close(self):
            pass

    app.dependency_overrides[get_db] = lambda: BrokenSession()
    with TestClient(app, raise_server_exceptions=False) as tc:
        resp = tc.post(
            "/api/v1/garments",
            json={
                "upload_id": staged["upload_id"],
                "name": "Should rollback",
                "display_category": "Tops",
            },
        )
        assert resp.status_code == 500

    # Permanent storage must have zero orphaned files
    assert list(test_settings.resolved_image_storage_dir().glob("*.png")) == []


def test_image_quality_validation_and_plain_garment_allowance(
    api_client: TestClient,
) -> None:
    """Reject tiny, extreme-aspect, and completely blank images; allow plain white/black garments."""
    # 1. Completely blank white & black images -> 422
    for color in ((255, 255, 255), (0, 0, 0)):
        blank_bytes = _make_png_bytes(color=color, blank=True)
        resp = api_client.post(
            "/api/v1/garments/classify",
            files={"file": ("blank.png", blank_bytes, "image/png")},
        )
        assert resp.status_code == 422
        assert "blank" in resp.json()["detail"].lower()

    # 2. Too small (< 64x64) -> 422
    tiny_bytes = _make_png_bytes(width=32, height=32)
    resp_tiny = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("tiny.png", tiny_bytes, "image/png")},
    )
    assert resp_tiny.status_code == 422
    assert "64" in resp_tiny.json()["detail"]

    # 3. Extreme aspect ratio (> 5:1) -> 422
    strip_bytes = _make_png_bytes(width=500, height=70)
    resp_strip = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("strip.png", strip_bytes, "image/png")},
    )
    assert resp_strip.status_code == 422

    # 4. Valid plain white garment on slightly off-white background (low contrast) -> 200
    buf = BytesIO()
    plain_white = Image.new("RGB", (128, 128), (242, 242, 242))
    draw = ImageDraw.Draw(plain_white)
    draw.rectangle([32, 24, 96, 108], fill=(252, 252, 252))
    plain_white.save(buf, format="PNG")
    resp_white = api_client.post(
        "/api/v1/garments/classify",
        files={"file": ("white_tee.png", buf.getvalue(), "image/png")},
    )
    assert resp_white.status_code == 200


def test_five_class_aggregation_uncertainty_and_duplicate_match(
    isolated_env,
) -> None:
    """Verify 5-class probability aggregation, uncertain flag, and non-blocking duplicate match."""
    # Split Accessories mass across bags + sunglasses + scarves + tops
    agg = aggregate_display_probabilities(
        {
            "bags": 0.25,
            "sunglasses": 0.20,
            "scarves": 0.15,
            "tops": 0.35,
            "shoes": 0.05,
        }
    )
    assert agg["Accessories"] == pytest.approx(0.60)
    assert agg["Tops"] == pytest.approx(0.35)
    assert agg["Shoes"] == pytest.approx(0.05)

    test_settings, TestingSessionLocal = isolated_env
    app = create_app()

    class UncertainMockInference(MockGarmentInferenceService):
        def classify_bytes(self, content: bytes) -> ClassificationResult:
            GarmentInferenceService.decode_and_validate_image(content)
            vec = np.full(768, 1.0 / np.sqrt(768), dtype=np.float32)
            return ClassificationResult(
                embedding=vec,
                ml_category="bags",
                display_category="Accessories",
                confidence=0.25,
                encoder_version="google/vit-base-patch16-224-in21k",
                display_confidence=0.60,
                display_margin=0.25,
                is_uncertain=True,
                top_suggestions=(("Accessories", 0.60), ("Tops", 0.35), ("Shoes", 0.05)),
            )

    def _override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_garment_inference_service] = (
        lambda: UncertainMockInference()
    )

    sample_bytes = _make_png_bytes((90, 90, 120))
    with TestClient(app) as tc:
        first_classify = tc.post(
            "/api/v1/garments/classify",
            files={"file": ("ambiguous.png", sample_bytes, "image/png")},
        )
        assert first_classify.status_code == 200
        payload1 = first_classify.json()
        assert payload1["is_uncertain"] is True
        assert payload1["duplicate_match"] is None
        assert [s["category"] for s in payload1["top_suggestions"]] == [
            "Accessories",
            "Tops",
            "Shoes",
        ]

        # Confirm with explicit category selection
        created = tc.post(
            "/api/v1/garments",
            json={
                "upload_id": payload1["upload_id"],
                "name": "Canvas Tote",
                "display_category": "Accessories",
            },
        )
        assert created.status_code == 201
        created_id = created.json()["id"]

        # Upload exact same image again -> duplicate_match is returned, non-blocking
        second_classify = tc.post(
            "/api/v1/garments/classify",
            files={"file": ("ambiguous_copy.png", sample_bytes, "image/png")},
        )
        assert second_classify.status_code == 200
        payload2 = second_classify.json()
        assert payload2["duplicate_match"] == {
            "id": created_id,
            "name": "Canvas Tote",
            "display_category": "Accessories",
        }
        # Confirming duplicate still succeeds (non-blocking warning)
        dup_created = tc.post(
            "/api/v1/garments",
            json={
                "upload_id": payload2["upload_id"],
                "name": "Canvas Tote Copy",
                "display_category": "Accessories",
            },
        )
        assert dup_created.status_code == 201
