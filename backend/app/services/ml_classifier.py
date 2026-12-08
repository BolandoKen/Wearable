"""Backend wrapper around the validated ViT + GarmentClassifier pipeline."""

from dataclasses import dataclass
from io import BytesIO
import threading

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener

from backend.app.services.categories import to_display_category

register_heif_opener()


class InvalidImageError(ValueError):
    """Raised when uploaded bytes cannot be decoded as a valid image."""


class MLServiceInitializationError(RuntimeError):
    """Raised when ViT or GarmentClassifier fails to initialize."""


@dataclass(frozen=True)
class ClassificationResult:
    """Result of ViT feature extraction + garment category classification."""

    embedding: np.ndarray
    ml_category: str
    display_category: str
    confidence: float
    encoder_version: str


class GarmentInferenceService:
    """Process-level singleton managing ViTFeatureExtractor and GarmentClassifier.

    Does not load compatibility or ranking models.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._extractor = None
        self._classifier = None
        self._init_error: str | None = None

    @property
    def status(self) -> str:
        if self._init_error is not None:
            return "error"
        if self._extractor is not None and self._classifier is not None:
            return "ready"
        return "unloaded"

    @property
    def device(self) -> str | None:
        if self._extractor is None:
            return None
        return str(self._extractor.device)

    def ensure_loaded(self) -> None:
        """Load ViT-B/16 and GarmentClassifier once per process."""
        if self._extractor is not None and self._classifier is not None:
            return
        with self._lock:
            if self._extractor is not None and self._classifier is not None:
                return
            try:
                from ml.pipelines.feature_extractor import ViTFeatureExtractor
                from ml.pipelines.garment_classifier import GarmentClassifier

                extractor = ViTFeatureExtractor()
                classifier = GarmentClassifier(device=extractor.device)
                self._extractor = extractor
                self._classifier = classifier
                self._init_error = None
            except Exception as exc:
                self._init_error = str(exc)
                raise MLServiceInitializationError(
                    f"Failed to initialize garment inference models: {exc}"
                ) from exc

    @staticmethod
    def decode_and_validate_image(content: bytes) -> Image.Image:
        """Verify image integrity, apply EXIF orientation, and convert to RGB."""
        try:
            with Image.open(BytesIO(content)) as img:
                img.verify()
            with Image.open(BytesIO(content)) as img:
                transposed = ImageOps.exif_transpose(img)
                return transposed.convert("RGB")
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise InvalidImageError(
                f"Invalid or corrupted image file: {exc}"
            ) from exc

    @classmethod
    def normalize_image_for_browser(
        cls, content: bytes, content_type: str
    ) -> tuple[bytes, str]:
        """Convert HEIC/HEIF uploads to browser-compatible JPEG bytes."""
        normalized_type = content_type.lower()
        if normalized_type not in {"image/heic", "image/heif"}:
            return content, normalized_type

        rgb_image = cls.decode_and_validate_image(content)
        output = BytesIO()
        rgb_image.save(output, format="JPEG", quality=92)
        return output.getvalue(), "image/jpeg"

    def classify_bytes(self, content: bytes) -> ClassificationResult:
        """Extract L2-normalized 768-dim ViT embedding and predict category."""
        rgb_image = self.decode_and_validate_image(content)
        self.ensure_loaded()
        assert self._extractor is not None and self._classifier is not None

        embedding = self._extractor.extract_embeddings([rgb_image])[0]
        prediction = self._classifier.predict(embedding)
        display_category = to_display_category(prediction.category)

        return ClassificationResult(
            embedding=embedding,
            ml_category=prediction.category,
            display_category=display_category,
            confidence=prediction.confidence,
            encoder_version=self._extractor.model_name,
        )

    def extract_embedding_bytes(self, content: bytes) -> tuple[np.ndarray, str]:
        """Extract only the 768-dim ViT embedding (used for image replacement)."""
        rgb_image = self.decode_and_validate_image(content)
        self.ensure_loaded()
        assert self._extractor is not None

        embedding = self._extractor.extract_embeddings([rgb_image])[0]
        return embedding, self._extractor.model_name


_inference_service = GarmentInferenceService()


def get_garment_inference_service() -> GarmentInferenceService:
    """Return the process-wide GarmentInferenceService instance."""
    return _inference_service
