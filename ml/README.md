# Wearable Machine Learning

Local PyTorch inference pipeline reconstructed from `ml/notebooks/Adaptive_Wardrobe_ViT_revised.ipynb`.

## Models & Assets (`ml/models/`)

- `baseline_compatibility_model.pt` — Selected Deep Sets compatibility model (`OutfitCompatibilityModel(embedding_dim=768, hidden_dim=256)`)
- `outfit_ranking_model.pt` — Fine-tuned Fill-in-the-Blank outfit ranking model (`OutfitCompatibilityModel(embedding_dim=768, hidden_dim=256)`)
- `garment_classifier.pt` — 11-class MLP garment category classifier
- `category_names.json` — Ordered list of 11 garment categories
- `google/vit-base-patch16-224-in21k` — Pretrained ViT-B/16 visual feature extractor (cached locally by `transformers` on first run)

## Environment Setup (Apple Silicon / MPS + CPU Fallback)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt
```

## Running Local Inference

Pass individual garment images:

```bash
.venv/bin/python -m ml.test_inference --images path/to/top.jpg path/to/bottom.jpg path/to/shoes.jpg
```

Or scan a directory of images:

```bash
.venv/bin/python -m ml.test_inference --dir path/to/wardrobe_images --top-k 5 --device auto
```

Optional flags:
- `--device {auto,mps,cpu,cuda}` — Defaults to `auto` (prefers Apple Silicon `mps`, falls back to `cpu`).
- `--top-k N` — Number of top ranked outfits to print (default `5`).
- `--override file.jpg=category` — Override predicted garment category when testing specific combinations.
