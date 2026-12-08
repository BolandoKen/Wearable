"""Local filesystem image storage with path-traversal protection."""

from dataclasses import dataclass
import hashlib
from pathlib import Path
import uuid

ALLOWED_IMAGE_EXTENSIONS: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
    "image/heif": ".heif",
}


class StorageSecurityError(ValueError):
    """Raised when a requested path escapes the configured storage root."""


class UnsupportedMediaError(ValueError):
    """Raised when an uploaded image has an unsupported content type or size."""


@dataclass(frozen=True)
class StoredImageResult:
    """Metadata returned after safely writing an uploaded image to disk."""

    relative_path: str
    sha256_hash: str
    size_bytes: int


class LocalImageStorage:
    """Manages garment images inside a sandboxed local storage directory."""

    def __init__(self, root_dir: Path, max_bytes: int = 10 * 1024 * 1024) -> None:
        self.root_dir = root_dir.resolve()
        self.root_dir.mkdir(parents=True, exist_ok=True)
        self.max_bytes = max_bytes

    def resolve_safe_path(self, relative_path: str) -> Path:
        """Resolve a relative path and ensure it stays inside root_dir."""
        if not relative_path or Path(relative_path).is_absolute():
            raise StorageSecurityError(f"Invalid relative path: {relative_path!r}")

        candidate = (self.root_dir / relative_path).resolve()
        try:
            candidate.relative_to(self.root_dir)
        except ValueError as exc:
            raise StorageSecurityError(
                f"Path traversal detected for {relative_path!r}"
            ) from exc
        return candidate

    def save_image(self, content: bytes, content_type: str) -> StoredImageResult:
        """Validate and persist image bytes under a unique safe filename."""
        ext = ALLOWED_IMAGE_EXTENSIONS.get(content_type.lower())
        if ext is None:
            raise UnsupportedMediaError(f"Unsupported image type: {content_type}")
        if len(content) == 0:
            raise UnsupportedMediaError("Uploaded image is empty.")
        if len(content) > self.max_bytes:
            raise UnsupportedMediaError(
                f"Image exceeds max size of {self.max_bytes} bytes."
            )

        filename = f"{uuid.uuid4().hex}{ext}"
        target = self.resolve_safe_path(filename)
        target.write_bytes(content)

        digest = hashlib.sha256(content).hexdigest()
        return StoredImageResult(
            relative_path=filename,
            sha256_hash=digest,
            size_bytes=len(content),
        )

    def delete_image(self, relative_path: str) -> bool:
        """Delete a stored image by relative path; returns True if removed."""
        target = self.resolve_safe_path(relative_path)
        if target.exists() and target.is_file():
            target.unlink()
            return True
        return False
