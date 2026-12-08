"""Local image storage security and lifecycle tests."""

from pathlib import Path

import pytest

from backend.app.services.storage import (
    LocalImageStorage,
    StorageSecurityError,
    UnsupportedMediaError,
)


def test_save_and_delete_image(tmp_path: Path) -> None:
    storage = LocalImageStorage(tmp_path / "images")
    result = storage.save_image(b"\xff\xd8\xff\xe0fake-jpeg", "image/jpeg")

    assert not Path(result.relative_path).is_absolute()
    assert result.relative_path.endswith(".jpg")
    saved_file = storage.resolve_safe_path(result.relative_path)
    assert saved_file.exists()

    assert storage.delete_image(result.relative_path) is True
    assert not saved_file.exists()
    assert storage.delete_image(result.relative_path) is False


def test_rejects_path_traversal_and_invalid_media(tmp_path: Path) -> None:
    storage = LocalImageStorage(tmp_path / "images", max_bytes=1024)

    with pytest.raises(StorageSecurityError):
        storage.resolve_safe_path("../secret.txt")

    with pytest.raises(StorageSecurityError):
        storage.resolve_safe_path("/etc/passwd")

    with pytest.raises(UnsupportedMediaError):
        storage.save_image(b"not allowed", "image/gif")

    with pytest.raises(UnsupportedMediaError):
        storage.save_image(b"x" * 2048, "image/png")
