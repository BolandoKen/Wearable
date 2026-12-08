"""End-to-end local inference pipeline orchestrating all ML stages."""

from dataclasses import dataclass
from pathlib import Path
import time
from typing import Sequence

from ml.pipelines.compatibility_scorer import CompatibilityScorer
from ml.pipelines.device import get_device
from ml.pipelines.feature_extractor import ImageLoadError, ViTFeatureExtractor
from ml.pipelines.garment_classifier import GarmentClassifier
from ml.pipelines.outfit_generator import GarmentItem, generate_outfits
from ml.pipelines.outfit_ranker import RankedOutfit, rank_outfits


@dataclass(frozen=True)
class ImageError:
    """Records an image that failed validation or feature extraction."""

    image_path: str
    error: str


@dataclass(frozen=True)
class InferenceTimings:
    """Wall-clock timings (in seconds) for each inference stage."""

    model_load_s: float
    feature_extraction_and_classification_s: float
    outfit_generation_s: float
    outfit_ranking_s: float
    total_s: float


@dataclass(frozen=True)
class InferenceReport:
    """Complete structured output from running the local inference pipeline."""

    device: str
    garments: list[GarmentItem]
    image_errors: list[ImageError]
    category_counts: dict[str, int]
    missing_categories: list[str]
    ranked_outfits: list[RankedOutfit]
    timings: InferenceTimings


class WearableInferencePipeline:
    """Runs ViT feature extraction, garment classification, and outfit ranking."""

    def __init__(self, preferred_device: str | None = None) -> None:
        t0 = time.perf_counter()
        self.device = get_device(preferred=preferred_device)
        self.feature_extractor = ViTFeatureExtractor(device=self.device)
        self.classifier = GarmentClassifier(device=self.device)
        self.scorer = CompatibilityScorer(device=self.device)
        self.model_load_s = time.perf_counter() - t0

    def run(
        self,
        image_paths: Sequence[str | Path],
        category_overrides: dict[str, str] | None = None,
    ) -> InferenceReport:
        """Process local garment images and return ranked outfit recommendations."""
        total_start = time.perf_counter()
        overrides = category_overrides or {}

        garments: list[GarmentItem] = []
        image_errors: list[ImageError] = []

        t_feat_start = time.perf_counter()
        for idx, raw_path in enumerate(image_paths):
            path = Path(raw_path)
            try:
                embedding = self.feature_extractor.extract_from_path(path)
                prediction = self.classifier.predict(embedding)
                override = overrides.get(str(raw_path)) or overrides.get(path.name)
                if override is not None and override not in self.classifier.category_names:
                    raise ValueError(
                        f"Invalid category override '{override}' for '{path.name}'. "
                        f"Valid categories: {self.classifier.category_names}"
                    )
                garments.append(
                    GarmentItem(
                        id=f"garment_{idx:03d}",
                        name=path.stem,
                        image_path=str(path),
                        category=override or prediction.category,
                        confidence=prediction.confidence,
                        embedding=embedding,
                    )
                )
            except (ImageLoadError, ValueError) as exc:
                image_errors.append(ImageError(image_path=str(path), error=str(exc)))
        feat_s = time.perf_counter() - t_feat_start

        t_gen_start = time.perf_counter()
        generation = generate_outfits(garments)
        gen_s = time.perf_counter() - t_gen_start

        t_rank_start = time.perf_counter()
        ranked_outfits = (
            rank_outfits(generation.candidates, self.scorer)
            if generation.candidates
            else []
        )
        rank_s = time.perf_counter() - t_rank_start

        total_s = time.perf_counter() - total_start

        return InferenceReport(
            device=str(self.device),
            garments=garments,
            image_errors=image_errors,
            category_counts=generation.category_counts,
            missing_categories=generation.missing_categories,
            ranked_outfits=ranked_outfits,
            timings=InferenceTimings(
                model_load_s=self.model_load_s,
                feature_extraction_and_classification_s=feat_s,
                outfit_generation_s=gen_s,
                outfit_ranking_s=rank_s,
                total_s=total_s,
            ),
        )
