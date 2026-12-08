"""Garment category classification from 768-dim ViT embeddings."""

from dataclasses import dataclass
import json
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

from ml.pipelines.device import (
    CATEGORY_NAMES_PATH,
    GARMENT_CLASSIFIER_PATH,
    get_device,
)


@dataclass(frozen=True)
class GarmentPrediction:
    """Predicted garment category and confidence score."""

    category: str
    confidence: float


def build_garment_classifier_head(
    num_classes: int,
    embedding_dim: int = 768,
) -> nn.Sequential:
    """Construct the exact classifier MLP head from the training notebook."""
    return nn.Sequential(
        nn.Linear(embedding_dim, 256),
        nn.LayerNorm(256),
        nn.ReLU(),
        nn.Dropout(0.3),
        nn.Linear(256, num_classes),
    )


class GarmentClassifier:
    """Predicts garment category from a 768-dim ViT embedding."""

    def __init__(
        self,
        model_path: Path = GARMENT_CLASSIFIER_PATH,
        category_names_path: Path = CATEGORY_NAMES_PATH,
        device: torch.device | None = None,
    ) -> None:
        self.device = device or get_device()
        with open(category_names_path, "r", encoding="utf-8") as f:
            self.category_names: list[str] = json.load(f)

        self.model = build_garment_classifier_head(
            num_classes=len(self.category_names),
        ).to(self.device)

        state_dict = torch.load(
            model_path,
            map_location=self.device,
            weights_only=True,
        )
        self.model.load_state_dict(state_dict)
        self.model.eval()

    @torch.inference_mode()
    def predict(self, embedding: np.ndarray) -> GarmentPrediction:
        """Predict category and softmax confidence for a single embedding."""
        x = torch.from_numpy(embedding).float().unsqueeze(0).to(self.device)
        logits = self.model(x)
        probabilities = torch.softmax(logits, dim=1)
        confidence, index = probabilities.max(dim=1)
        return GarmentPrediction(
            category=self.category_names[int(index.item())],
            confidence=float(confidence.item()),
        )
