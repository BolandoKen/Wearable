"""Device selection and shared model path constants."""

from pathlib import Path
import torch

ML_ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ML_ROOT / "models"

VIT_MODEL_NAME = "google/vit-base-patch16-224-in21k"
CATEGORY_NAMES_PATH = MODELS_DIR / "category_names.json"
GARMENT_CLASSIFIER_PATH = MODELS_DIR / "garment_classifier.pt"
COMPATIBILITY_MODEL_PATH = MODELS_DIR / "baseline_compatibility_model.pt"
RANKING_MODEL_PATH = MODELS_DIR / "outfit_ranking_model.pt"


def get_device(preferred: str | None = None) -> torch.device:
    """Select Apple Silicon MPS when available, else CUDA, else CPU."""
    if preferred is not None:
        if preferred == "mps" and not torch.backends.mps.is_available():
            return torch.device("cpu")
        if preferred == "cuda" and not torch.cuda.is_available():
            return torch.device("cpu")
        return torch.device(preferred)

    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")
