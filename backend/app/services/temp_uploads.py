"""Temporary upload store with server-generated IDs, TTL expiration, and cleanup."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import uuid

import numpy as np

from backend.app.services.storage import ALLOWED_IMAGE_EXTENSIONS, UnsupportedMediaError


class TempUploadNotFoundError(LookupError):
    """Raised when a temporary upload ID does not exist."""


class TempUploadExpiredError(LookupError):
    """Raised when a temporary upload ID has expired."""


@dataclass(frozen=True)
class TempUploadRecord:
    """Metadata and cached embedding for a staged garment upload."""

    upload_id: str
    content_type: str
    image_path: Path
    sha256_hash: str
    embedding: np.ndarray
    encoder_version: str
    predicted_ml_category: str
    predicted_display_category: str
    confidence: float
    expires_at: datetime


class TempUploadStore:
    """Manages short-lived staged uploads before user confirmation."""

    def __init__(self, tmp_dir: Path, ttl_seconds: int = 1800) -> None:
        self.tmp_dir = tmp_dir.resolve()
        self.tmp_dir.mkdir(parents=True, exist_ok=True)
        self.ttl_seconds = ttl_seconds

    def _meta_path(self, upload_id: str) -> Path:
        return self.tmp_dir / f"{upload_id}.json"

    def _emb_path(self, upload_id: str) -> Path:
        return self.tmp_dir / f"{upload_id}.npy"

    def cleanup_expired(self) -> int:
        """Delete any expired temporary upload files from disk."""
        now = datetime.now(timezone.utc)
        removed = 0
        for meta_file in self.tmp_dir.glob("*.json"):
            try:
                data = json.loads(meta_file.read_text(encoding="utf-8"))
                expires_at = datetime.fromisoformat(data["expires_at"])
                if expires_at <= now:
                    self._delete_files(meta_file.stem, Path(data["image_path"]))
                    removed += 1
            except Exception:
                # Corrupt metadata file; remove safely
                meta_file.unlink(missing_ok=True)
        return removed

    def _delete_files(self, upload_id: str, image_path: Path | None = None) -> None:
        self._meta_path(upload_id).unlink(missing_ok=True)
        self._emb_path(upload_id).unlink(missing_ok=True)
        if image_path is not None:
            image_path.unlink(missing_ok=True)

    def create(
        self,
        *,
        content: bytes,
        content_type: str,
        embedding: np.ndarray,
        encoder_version: str,
        predicted_ml_category: str,
        predicted_display_category: str,
        confidence: float,
    ) -> TempUploadRecord:
        """Stage image bytes and precomputed embedding on disk."""
        self.cleanup_expired()

        ext = ALLOWED_IMAGE_EXTENSIONS.get(content_type.lower())
        if ext is None:
            raise UnsupportedMediaError(f"Unsupported image type: {content_type}")

        upload_id = uuid.uuid4().hex
        image_path = self.tmp_dir / f"{upload_id}{ext}"
        image_path.write_bytes(content)

        emb_array = np.asarray(embedding, dtype=np.float32)
        np.save(self._emb_path(upload_id), emb_array, allow_pickle=False)

        sha256_hash = hashlib.sha256(content).hexdigest()
        expires_at = datetime.now(timezone.utc) + timedelta(seconds=self.ttl_seconds)

        meta = {
            "upload_id": upload_id,
            "content_type": content_type.lower(),
            "image_path": str(image_path),
            "sha256_hash": sha256_hash,
            "encoder_version": encoder_version,
            "predicted_ml_category": predicted_ml_category,
            "predicted_display_category": predicted_display_category,
            "confidence": float(confidence),
            "expires_at": expires_at.isoformat(),
        }
        self._meta_path(upload_id).write_text(
            json.dumps(meta), encoding="utf-8"
        )

        return TempUploadRecord(
            upload_id=upload_id,
            content_type=content_type.lower(),
            image_path=image_path,
            sha256_hash=sha256_hash,
            embedding=emb_array,
            encoder_version=encoder_version,
            predicted_ml_category=predicted_ml_category,
            predicted_display_category=predicted_display_category,
            confidence=float(confidence),
            expires_at=expires_at,
        )

    def get(self, upload_id: str) -> TempUploadRecord:
        """Retrieve a valid, non-expired temporary upload record."""
        if not upload_id.isalnum():
            raise TempUploadNotFoundError(f"Invalid upload ID: {upload_id}")

        meta_file = self._meta_path(upload_id)
        if not meta_file.exists():
            raise TempUploadNotFoundError(f"Upload not found: {upload_id}")

        data = json.loads(meta_file.read_text(encoding="utf-8"))
        image_path = Path(data["image_path"])
        expires_at = datetime.fromisoformat(data["expires_at"])

        if expires_at <= datetime.now(timezone.utc):
            self._delete_files(upload_id, image_path)
            raise TempUploadExpiredError(f"Upload expired: {upload_id}")

        emb_file = self._emb_path(upload_id)
        if not image_path.exists() or not emb_file.exists():
            self._delete_files(upload_id, image_path)
            raise TempUploadNotFoundError(f"Upload assets missing: {upload_id}")

        embedding = np.load(emb_file, allow_pickle=False)
        return TempUploadRecord(
            upload_id=upload_id,
            content_type=data["content_type"],
            image_path=image_path,
            sha256_hash=data["sha256_hash"],
            embedding=np.asarray(embedding, dtype=np.float32),
            encoder_version=data["encoder_version"],
            predicted_ml_category=data["predicted_ml_category"],
            predicted_display_category=data["predicted_display_category"],
            confidence=float(data["confidence"]),
            expires_at=expires_at,
        )

    def delete(self, upload_id: str) -> None:
        """Remove staged temporary files after successful persistence."""
        meta_file = self._meta_path(upload_id)
        image_path: Path | None = None
        if meta_file.exists():
            try:
                data = json.loads(meta_file.read_text(encoding="utf-8"))
                image_path = Path(data["image_path"])
            except Exception:
                image_path = None
        self._delete_files(upload_id, image_path)
