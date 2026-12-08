"""Adaptive preference memory matching Adaptive_Wardrobe_ViT_revised.ipynb (Phase 8)."""

from typing import Sequence

import numpy as np

PREFERENCE_EMBEDDING_DIM = 768
PREFERENCE_LEARNING_RATE = 0.2
PERSONALIZATION_WEIGHT = 0.3
_NORM_EPS = 1e-8


def compute_outfit_embedding(
    garment_embeddings: Sequence[np.ndarray],
) -> np.ndarray:
    """Compute the L2-normalized mean of constituent 768-dim garment embeddings."""
    if not garment_embeddings:
        raise ValueError("Cannot compute outfit embedding from empty garment list.")
    vectors = np.asarray(garment_embeddings, dtype=np.float32)
    mean_vector = vectors.mean(axis=0)
    norm = max(float(np.linalg.norm(mean_vector)), _NORM_EPS)
    return (mean_vector / norm).astype(np.float32)


def derive_preference_profile(
    feedback_entries: Sequence[tuple[str, np.ndarray]],
    dim: int = PREFERENCE_EMBEDDING_DIM,
) -> np.ndarray:
    """Derive the 768-dim preference profile from persisted feedback entries."""
    profile = np.zeros(dim, dtype=np.float32)
    for feedback_value, outfit_emb in feedback_entries:
        direction = 1.0 if feedback_value == "like" else -1.0
        profile = profile + (PREFERENCE_LEARNING_RATE * direction) * outfit_emb
    return profile.astype(np.float32)


def score_preference_alignment(
    outfit_embedding: np.ndarray,
    profile: np.ndarray,
) -> float:
    """Compute cosine similarity between an outfit embedding and the preference profile."""
    norm = float(np.linalg.norm(profile))
    if norm <= _NORM_EPS:
        return 0.0
    return float(np.dot(outfit_embedding, profile / norm))


def compute_personalized_score(
    base_score: float,
    preference_score: float,
    weight: float = PERSONALIZATION_WEIGHT,
) -> float:
    """Compute unbounded personalized ranking score: base_score + 0.3 * preference_score."""
    return float(base_score + weight * preference_score)
