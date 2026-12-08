"""Safe startup repair for legacy HEIC/HEIF garment images."""

from sqlalchemy.orm import Session

from backend.app.models.garment import Garment
from backend.app.services.ml_classifier import (
    GarmentInferenceService,
    InvalidImageError,
    MLServiceInitializationError,
)
from backend.app.services.storage import LocalImageStorage, StorageSecurityError


def repair_existing_heic_garments(
    db: Session,
    storage: LocalImageStorage,
    inference: GarmentInferenceService | None = None,
) -> int:
    """Convert any stored .heic/.heif garment images to JPEG and keep embeddings consistent."""
    candidates = [
        garment
        for garment in db.query(Garment).all()
        if garment.image_path.lower().endswith((".heic", ".heif"))
    ]
    if not candidates:
        return 0

    repaired_count = 0
    for garment in candidates:
        old_path = garment.image_path
        try:
            source_file = storage.resolve_safe_path(old_path)
        except StorageSecurityError:
            continue
        if not source_file.exists() or not source_file.is_file():
            continue

        try:
            raw_bytes = source_file.read_bytes()
            jpeg_bytes, jpeg_mime = GarmentInferenceService.normalize_image_for_browser(
                raw_bytes, "image/heic"
            )
            stored = storage.save_image(jpeg_bytes, jpeg_mime)
        except (OSError, InvalidImageError):
            continue

        try:
            garment.image_path = stored.relative_path
            garment.image_hash = stored.sha256_hash

            if garment.embedding is not None:
                if inference is not None:
                    try:
                        emb, encoder_version = inference.extract_embedding_bytes(
                            jpeg_bytes
                        )
                        garment.embedding.embedding_bytes = emb.astype(
                            "<f4"
                        ).tobytes()
                        garment.embedding.embedding_dim = int(emb.shape[0])
                        garment.embedding.encoder_version = encoder_version
                    except (InvalidImageError, MLServiceInitializationError):
                        pass
                garment.embedding.image_hash = stored.sha256_hash

            db.commit()
            repaired_count += 1
        except Exception:
            db.rollback()
            storage.delete_image(stored.relative_path)
            raise

        if old_path != stored.relative_path:
            storage.delete_image(old_path)

    return repaired_count
