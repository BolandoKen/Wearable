"""Backend wrapper around the validated CompatibilityScorer (baseline + ranking)."""

from dataclasses import dataclass
import threading
from typing import Sequence

import numpy as np
import torch

from ml.pipelines.compatibility_scorer import CompatibilityScorer


class RecommendationModelInitError(RuntimeError):
    """Raised when compatibility or ranking models fail to initialize."""


@dataclass(frozen=True)
class ScoredCandidate:
    """Raw model scores for a single (top, bottom, shoe) candidate."""

    compatibility_score: float
    ranking_score: float
    combined_score: float


class OutfitRecommendationService:
    """Process-level singleton managing baseline compatibility and ranking models."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._scorer: CompatibilityScorer | None = None
        self._init_error: str | None = None

    @property
    def status(self) -> str:
        if self._init_error is not None:
            return "error"
        if self._scorer is not None:
            return "ready"
        return "unloaded"

    @property
    def device(self) -> str | None:
        if self._scorer is None:
            return None
        return str(self._scorer.device)

    def ensure_loaded(self) -> None:
        """Load baseline compatibility and ranking models once per process."""
        if self._scorer is not None:
            return
        with self._lock:
            if self._scorer is not None:
                return
            try:
                scorer = CompatibilityScorer()
                self._scorer = scorer
                self._init_error = None
            except Exception as exc:
                self._init_error = str(exc)
                raise RecommendationModelInitError(
                    f"Failed to initialize recommendation models: {exc}"
                ) from exc

    @torch.inference_mode()
    def score_candidates_chunked(
        self,
        embedding_triplets: Sequence[tuple[np.ndarray, np.ndarray, np.ndarray]],
        batch_size: int = 256,
    ) -> list[ScoredCandidate]:
        """Score candidate outfits in bounded batches using exact 0.6/0.4 formula."""
        if not embedding_triplets:
            return []

        self.ensure_loaded()
        assert self._scorer is not None

        device = self._scorer.device
        compat_model = self._scorer.compatibility_model
        rank_model = self._scorer.ranking_model
        compat_model.eval()
        rank_model.eval()

        results: list[ScoredCandidate] = []
        for start in range(0, len(embedding_triplets), batch_size):
            chunk = embedding_triplets[start : start + batch_size]
            vectors = np.asarray(chunk, dtype=np.float32)  # (B, 3, 768)
            x = torch.from_numpy(vectors).to(device)
            mask = torch.ones(x.shape[:2], dtype=torch.bool, device=device)

            compat_probs = torch.sigmoid(compat_model(x, mask)).cpu().tolist()
            rank_probs = torch.sigmoid(rank_model(x, mask)).cpu().tolist()

            if isinstance(compat_probs, float):
                compat_probs = [compat_probs]
            if isinstance(rank_probs, float):
                rank_probs = [rank_probs]

            for c_score, r_score in zip(compat_probs, rank_probs):
                c_val = float(c_score)
                r_val = float(r_score)
                results.append(
                    ScoredCandidate(
                        compatibility_score=c_val,
                        ranking_score=r_val,
                        combined_score=0.6 * c_val + 0.4 * r_val,
                    )
                )

        return results


_recommender_service = OutfitRecommendationService()


def get_outfit_recommendation_service() -> OutfitRecommendationService:
    """Return the process-wide OutfitRecommendationService instance."""
    return _recommender_service
