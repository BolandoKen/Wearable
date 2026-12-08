"""Modular local inference pipeline for Wearable."""

from ml.pipelines.compatibility_scorer import CompatibilityScorer, OutfitCompatibilityModel
from ml.pipelines.device import get_device
from ml.pipelines.feature_extractor import ImageLoadError, ViTFeatureExtractor
from ml.pipelines.garment_classifier import GarmentClassifier, GarmentPrediction
from ml.pipelines.inference_pipeline import (
    InferenceReport,
    WearableInferencePipeline,
)
from ml.pipelines.outfit_generator import GarmentItem, OutfitGenerationResult, generate_outfits
from ml.pipelines.outfit_ranker import RankedOutfit, rank_outfits

__all__ = [
    "CompatibilityScorer",
    "GarmentClassifier",
    "GarmentItem",
    "GarmentPrediction",
    "ImageLoadError",
    "InferenceReport",
    "OutfitCompatibilityModel",
    "OutfitGenerationResult",
    "RankedOutfit",
    "ViTFeatureExtractor",
    "WearableInferencePipeline",
    "generate_outfits",
    "get_device",
    "rank_outfits",
]
