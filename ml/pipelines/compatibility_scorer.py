"""Outfit compatibility and ranking scoring models."""

from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

import numpy as np
import torch
import torch.nn as nn

from ml.pipelines.device import (
    COMPATIBILITY_MODEL_PATH,
    RANKING_MODEL_PATH,
    get_device,
)


class OutfitCompatibilityModel(nn.Module):
    """Deep Sets permutation-invariant network for outfit scoring."""

    def __init__(self, embedding_dim: int = 768, hidden_dim: int = 256) -> None:
        super().__init__()
        self.item_encoder = nn.Sequential(
            nn.Linear(embedding_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),
        )
        self.classifier = nn.Sequential(
            nn.Linear(hidden_dim * 2, 128),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(128, 1),
        )

    def forward(self, x: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
        x = self.item_encoder(x)
        expanded_mask = mask.unsqueeze(-1)

        mean_pool = (
            (x * expanded_mask).sum(dim=1)
            / expanded_mask.sum(dim=1).clamp(min=1)
        )
        max_pool = x.masked_fill(~expanded_mask, float("-inf")).max(dim=1).values
        outfit_features = torch.cat([mean_pool, max_pool], dim=1)
        return self.classifier(outfit_features).squeeze(-1)


@dataclass(frozen=True)
class OutfitScore:
    """Combined compatibility and ranking score for a candidate outfit."""

    compatibility: float
    ranking: float
    score: float


class CompatibilityScorer:
    """Scores outfits using the selected compatibility and ranking models."""

    def __init__(
        self,
        compatibility_model_path: Path = COMPATIBILITY_MODEL_PATH,
        ranking_model_path: Path = RANKING_MODEL_PATH,
        device: torch.device | None = None,
    ) -> None:
        self.device = device or get_device()

        self.compatibility_model = OutfitCompatibilityModel(
            embedding_dim=768,
            hidden_dim=256,
        ).to(self.device)
        self.compatibility_model.load_state_dict(
            torch.load(
                compatibility_model_path,
                map_location=self.device,
                weights_only=True,
            )
        )
        self.compatibility_model.eval()

        self.ranking_model = OutfitCompatibilityModel(
            embedding_dim=768,
            hidden_dim=256,
        ).to(self.device)
        self.ranking_model.load_state_dict(
            torch.load(
                ranking_model_path,
                map_location=self.device,
                weights_only=True,
            )
        )
        self.ranking_model.eval()

    @torch.inference_mode()
    def score_embeddings(self, embeddings: Sequence[np.ndarray]) -> OutfitScore:
        """Compute compatibility, ranking, and weighted score (0.6 / 0.4)."""
        if not embeddings:
            raise ValueError("Cannot score an empty outfit.")

        vectors = np.asarray(embeddings, dtype=np.float32)
        x = torch.from_numpy(vectors).unsqueeze(0).to(self.device)
        mask = torch.ones(x.shape[:2], dtype=torch.bool, device=self.device)

        compatibility = float(torch.sigmoid(self.compatibility_model(x, mask)).item())
        ranking = float(torch.sigmoid(self.ranking_model(x, mask)).item())
        score = 0.6 * compatibility + 0.4 * ranking

        return OutfitScore(
            compatibility=compatibility,
            ranking=ranking,
            score=score,
        )
