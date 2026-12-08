"""ViT-B/16 visual feature extraction matching the original notebook."""

from pathlib import Path
from typing import Sequence

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image, UnidentifiedImageError
from pillow_heif import register_heif_opener
from transformers import ViTImageProcessor, ViTModel

from ml.pipelines.device import VIT_MODEL_NAME, get_device

register_heif_opener()


class ImageLoadError(Exception):
    """Raised when an image file is missing, unreadable, or invalid."""


class ViTFeatureExtractor:
    """Frozen ViT-B/16 encoder producing L2-normalized 768-dim CLS embeddings."""

    def __init__(
        self,
        model_name: str = VIT_MODEL_NAME,
        device: torch.device | None = None,
    ) -> None:
        self.model_name = model_name
        self.device = device or get_device()
        self.processor = ViTImageProcessor.from_pretrained(model_name)
        self.vit = ViTModel.from_pretrained(model_name).to(self.device)
        self.vit.eval()
        for param in self.vit.parameters():
            param.requires_grad = False
        self.embedding_dim: int = int(self.vit.config.hidden_size)

    @staticmethod
    def load_image(image_path: str | Path) -> Image.Image:
        """Load and validate an image file, converting it to RGB."""
        path = Path(image_path)
        if not path.exists() or not path.is_file():
            raise ImageLoadError(f"Image file not found: {path}")
        try:
            with Image.open(path) as img:
                img.verify()
            with Image.open(path) as img:
                return img.convert("RGB")
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ImageLoadError(f"Invalid or corrupted image '{path}': {exc}") from exc

    @torch.inference_mode()
    def extract_embeddings(self, images: Sequence[Image.Image]) -> np.ndarray:
        """Extract L2-normalized CLS embeddings for a batch of PIL images."""
        if not images:
            return np.empty((0, self.embedding_dim), dtype=np.float32)

        rgb_images = [img.convert("RGB") for img in images]
        inputs = self.processor(images=rgb_images, return_tensors="pt")
        inputs = {key: value.to(self.device) for key, value in inputs.items()}

        outputs = self.vit(**inputs)
        embeddings = outputs.last_hidden_state[:, 0, :]
        embeddings = F.normalize(embeddings, p=2, dim=1)
        return embeddings.cpu().numpy().astype(np.float32)

    def extract_from_path(self, image_path: str | Path) -> np.ndarray:
        """Load a single image from disk and return its 768-dim embedding."""
        image = self.load_image(image_path)
        return self.extract_embeddings([image])[0]
