"""Backend wrapper around the validated ViT + GarmentClassifier pipeline."""

from dataclasses import dataclass
from io import BytesIO
import threading

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener

from backend.app.services.categories import (
    aggregate_display_probabilities,
    to_display_category,
)

register_heif_opener()

# Provisional pre-inference image quality thresholds calibrated against all
# 21 workspace garment photos (min size 236x365, max aspect 2.06, min lum_std 33.7).
MIN_IMAGE_DIMENSION_PX = 64
MAX_IMAGE_ASPECT_RATIO = 5.0
BLANK_LUMINANCE_STD_THRESHOLD = 1.5
BLANK_CHANNEL_RANGE_THRESHOLD = 8.0

# Provisional 5-class display uncertainty thresholds (evaluated against 21 real
# garments where min aggregated top-1 = 0.988 and min margin = 0.977).
UNCERTAIN_DISPLAY_CONFIDENCE_THRESHOLD = 0.70
UNCERTAIN_DISPLAY_MARGIN_THRESHOLD = 0.25


class InvalidImageError(ValueError):
    """Raised when uploaded bytes cannot be decoded as a valid image."""


class ImageValidationError(InvalidImageError):
    """Raised when a decoded image fails resolution, aspect, or blankness checks."""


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
    display_confidence: float | None = None
    display_margin: float | None = None
    is_uncertain: bool = False
    top_suggestions: tuple[tuple[str, float], ...] = ()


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
    def validate_image_quality(rgb_image: Image.Image) -> None:
        """Reject tiny, extreme-aspect, or completely blank images without rejecting plain garments."""
        width, height = rgb_image.size
        if min(width, height) < MIN_IMAGE_DIMENSION_PX:
            raise ImageValidationError(
                f"Image resolution is too small ({width}×{height} px). "
                f"Please upload a photo at least {MIN_IMAGE_DIMENSION_PX}×{MIN_IMAGE_DIMENSION_PX} pixels."
            )

        aspect_ratio = max(width / height, height / width)
        if aspect_ratio > MAX_IMAGE_ASPECT_RATIO:
            raise ImageValidationError(
                "Image proportions are too narrow or wide. "
                "Please upload a standard photo of a single garment."
            )

        arr = np.asarray(rgb_image, dtype=np.float32)
        luminance = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
        lum_std = float(np.std(luminance))
        max_channel_range = float(np.max(np.ptp(arr, axis=(0, 1))))
        if (
            lum_std < BLANK_LUMINANCE_STD_THRESHOLD
            and max_channel_range < BLANK_CHANNEL_RANGE_THRESHOLD
        ):
            raise ImageValidationError(
                "This image appears completely blank. Please upload a photo of a clothing item."
            )

    @staticmethod
    def decode_and_validate_image(content: bytes) -> Image.Image:
        """Verify image integrity, apply EXIF orientation, convert to RGB, and check quality."""
        try:
            with Image.open(BytesIO(content)) as img:
                img.verify()
            with Image.open(BytesIO(content)) as img:
                transposed = ImageOps.exif_transpose(img)
                rgb = transposed.convert("RGB")
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise InvalidImageError(
                f"Invalid or corrupted image file: {exc}"
            ) from exc

        GarmentInferenceService.validate_image_quality(rgb)
        return rgb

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
        prediction, ml_probs = self._classifier.predict_with_probabilities(embedding)
        display_probs = aggregate_display_probabilities(ml_probs)
        ranked_display = sorted(
            display_probs.items(), key=lambda item: item[1], reverse=True
        )
        top_display_cat, top_display_prob = ranked_display[0]
        second_display_prob = ranked_display[1][1] if len(ranked_display) > 1 else 0.0
        display_margin = max(0.0, top_display_prob - second_display_prob)
        is_uncertain = (
            top_display_prob < UNCERTAIN_DISPLAY_CONFIDENCE_THRESHOLD
            or display_margin < UNCERTAIN_DISPLAY_MARGIN_THRESHOLD
        )

        # Preserve ML->display mapping when aggregated probabilities match; otherwise
        # use the aggregated 5-class leader so UI category aligns with summed probabilities.
        display_category = top_display_cat or to_display_category(prediction.category)

        return ClassificationResult(
            embedding=embedding,
            ml_category=prediction.category,
            display_category=display_category,
            confidence=prediction.confidence,
            encoder_version=self._extractor.model_name,
            display_confidence=top_display_prob,
            display_margin=display_margin,
            is_uncertain=is_uncertain,
            top_suggestions=tuple(ranked_display[:3]),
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
