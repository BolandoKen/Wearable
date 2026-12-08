"""Database schema, Alembic migration, constraint, and embedding tests."""

import json

import numpy as np
import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.models import (
    Garment,
    GarmentEmbedding,
    Outfit,
    OutfitFeedback,
    OutfitItem,
    SavedOutfit,
    UserPreferences,
    build_combination_key,
)


def test_alembic_creates_all_expected_tables(db_session: Session) -> None:
    inspector = inspect(db_session.bind)
    tables = set(inspector.get_table_names())
    expected = {
        "garments",
        "garment_embeddings",
        "outfits",
        "outfit_items",
        "saved_outfits",
        "outfit_feedback",
        "user_preferences",
        "alembic_version",
    }
    assert expected.issubset(tables)


def test_sqlite_foreign_keys_enabled(db_session: Session) -> None:
    fk_status = db_session.execute(text("PRAGMA foreign_keys")).scalar_one()
    assert fk_status == 1


def test_embedding_binary_roundtrip_and_invalidation(db_session: Session) -> None:
    garment = Garment(
        id="g-001",
        name="Oxford shirt",
        display_category="Tops",
        ml_category="tops",
        classification_confidence=0.99,
        color="White",
        image_path="abc.jpg",
        image_hash="hash_v1",
    )
    vector = np.ones(768, dtype=np.float32) * 0.25
    embedding = GarmentEmbedding(
        garment=garment,
        embedding_blob=vector.tobytes(),
        embedding_dim=768,
        dtype="float32",
        encoder_version="google/vit-base-patch16-224-in21k",
        image_hash="hash_v1",
    )
    db_session.add(garment)
    db_session.commit()

    loaded = db_session.get(Garment, "g-001")
    assert loaded is not None and loaded.embedding is not None
    restored = np.frombuffer(loaded.embedding.embedding_blob, dtype=np.float32)
    assert restored.shape == (768,)
    assert np.allclose(restored, vector)
    assert loaded.embedding.is_valid_for(loaded, "google/vit-base-patch16-224-in21k")

    # Changing image hash invalidates cached embedding
    loaded.image_hash = "hash_v2"
    assert not loaded.embedding.is_valid_for(loaded, "google/vit-base-patch16-224-in21k")
    # Changing encoder version invalidates cached embedding
    loaded.image_hash = "hash_v1"
    assert not loaded.embedding.is_valid_for(loaded, "google/vit-base-patch16-224-v2")


def test_unique_and_foreign_key_constraints(db_session: Session) -> None:
    top = Garment(
        id="g-top",
        name="Tee",
        display_category="Tops",
        ml_category="tops",
        image_path="top.jpg",
        image_hash="h1",
    )
    bottom = Garment(
        id="g-bottom",
        name="Jeans",
        display_category="Bottoms",
        ml_category="bottoms",
        image_path="bottom.jpg",
        image_hash="h2",
    )
    shoes = Garment(
        id="g-shoes",
        name="Sneakers",
        display_category="Shoes",
        ml_category="shoes",
        image_path="shoes.jpg",
        image_hash="h3",
    )
    db_session.add_all([top, bottom, shoes])
    db_session.flush()

    combo_key = build_combination_key(["g-shoes", "g-top", "g-bottom"])
    outfit = Outfit(
        id="outfit-1",
        combination_key=combo_key,
        title="Everyday",
        compatibility_score=0.91,
        ranking_score=0.88,
        combined_score=0.898,
    )
    db_session.add(outfit)
    db_session.flush()

    db_session.add_all(
        [
            OutfitItem(
                outfit_id=outfit.id,
                garment_id=top.id,
                position=0,
                garment_name_snapshot=top.name,
                display_category_snapshot=top.display_category,
                ml_category_snapshot=top.ml_category,
            ),
            OutfitItem(
                outfit_id=outfit.id,
                garment_id=bottom.id,
                position=1,
                garment_name_snapshot=bottom.name,
                display_category_snapshot=bottom.display_category,
                ml_category_snapshot=bottom.ml_category,
            ),
            OutfitItem(
                outfit_id=outfit.id,
                garment_id=shoes.id,
                position=2,
                garment_name_snapshot=shoes.name,
                display_category_snapshot=shoes.display_category,
                ml_category_snapshot=shoes.ml_category,
            ),
        ]
    )
    db_session.add(SavedOutfit(outfit_id=outfit.id))
    db_session.commit()

    # Duplicate save rejected
    db_session.add(SavedOutfit(outfit_id=outfit.id))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Foreign key violation rejected
    db_session.add(SavedOutfit(outfit_id="nonexistent-outfit"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_garment_deletion_preserves_saved_outfit_snapshots(db_session: Session) -> None:
    top = Garment(
        id="g-del-top",
        name="Linen shirt",
        display_category="Tops",
        ml_category="tops",
        image_path="linen.jpg",
        image_hash="h-linen",
    )
    db_session.add(top)
    outfit = Outfit(
        id="outfit-del-test",
        combination_key="g-del-top",
        title="Summer edit",
    )
    db_session.add(outfit)
    db_session.flush()
    db_session.add(
        OutfitItem(
            outfit_id=outfit.id,
            garment_id=top.id,
            position=0,
            garment_name_snapshot=top.name,
            display_category_snapshot=top.display_category,
            ml_category_snapshot=top.ml_category,
        )
    )
    db_session.add(SavedOutfit(outfit_id=outfit.id))
    db_session.add(OutfitFeedback(outfit_id=outfit.id, feedback="like"))
    db_session.add(
        UserPreferences(
            id=1,
            preferred_styles_json=json.dumps(["Minimal"]),
            preferred_colors_json=json.dumps(["White"]),
        )
    )
    db_session.commit()

    # Delete garment -> outfit_items.garment_id becomes NULL, snapshot remains
    db_session.delete(top)
    db_session.commit()

    saved = db_session.query(SavedOutfit).filter_by(outfit_id=outfit.id).one()
    assert saved.outfit.items[0].garment_id is None
    assert saved.outfit.items[0].garment_name_snapshot == "Linen shirt"

    prefs = db_session.get(UserPreferences, 1)
    assert prefs is not None
    assert json.loads(prefs.preferred_styles_json) == ["Minimal"]
