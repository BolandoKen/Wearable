"""Standalone CLI test script for the Wearable local ML inference pipeline."""

import argparse
from pathlib import Path
import sys

from ml.pipelines.inference_pipeline import WearableInferencePipeline

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".heic", ".heif"}


def parse_overrides(raw_overrides: list[str] | None) -> dict[str, str]:
    """Parse --override name=category arguments."""
    overrides: dict[str, str] = {}
    if not raw_overrides:
        return overrides
    for entry in raw_overrides:
        if "=" not in entry:
            raise ValueError(f"Invalid --override '{entry}'. Expected format: filename=category")
        key, value = entry.split("=", 1)
        overrides[key.strip()] = value.strip()
    return overrides


def collect_images(images: list[str] | None, directory: str | None) -> list[str]:
    """Collect image paths from --images and/or --dir."""
    paths: list[str] = []
    if images:
        paths.extend(images)
    if directory:
        dir_path = Path(directory)
        if not dir_path.exists() or not dir_path.is_dir():
            raise FileNotFoundError(f"Directory not found: {directory}")
        for item in sorted(dir_path.iterdir()):
            if item.is_file() and item.suffix.lower() in SUPPORTED_EXTENSIONS:
                paths.append(str(item))
    return paths


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run local Wearable ML inference on clothing images."
    )
    parser.add_argument(
        "--images",
        nargs="+",
        help="One or more local garment image paths.",
    )
    parser.add_argument(
        "--dir",
        help="Directory containing garment images.",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=5,
        help="Number of top ranked outfits to display (default: 5).",
    )
    parser.add_argument(
        "--device",
        choices=["auto", "mps", "cpu", "cuda"],
        default="auto",
        help="Execution device (default: auto).",
    )
    parser.add_argument(
        "--override",
        nargs="*",
        help="Optional category overrides in filename=category format.",
    )

    args = parser.parse_args()

    try:
        image_paths = collect_images(args.images, args.dir)
        if not image_paths:
            print("Error: Provide at least one image via --images or --dir.", file=sys.stderr)
            return 2
        overrides = parse_overrides(args.override)
    except (FileNotFoundError, ValueError) as exc:
        print(f"Input error: {exc}", file=sys.stderr)
        return 2

    preferred_device = None if args.device == "auto" else args.device
    pipeline = WearableInferencePipeline(preferred_device=preferred_device)
    report = pipeline.run(image_paths=image_paths, category_overrides=overrides)

    print(f"Device: {report.device}")
    print(f"Processed garments: {len(report.garments)}")
    for garment in report.garments:
        print(
            f"  - {garment.name}: {garment.category} "
            f"(confidence: {garment.confidence:.4f})"
        )

    if report.image_errors:
        print(f"\nImage errors ({len(report.image_errors)}):")
        for err in report.image_errors:
            print(f"  - {err.image_path}: {err.error}")

    print(f"\nCategory counts: {report.category_counts}")
    if report.missing_categories:
        print(
            "Outfit generation skipped — missing required categories: "
            + ", ".join(report.missing_categories)
        )
    else:
        print(f"Generated and ranked {len(report.ranked_outfits)} outfits:")
        for outfit in report.ranked_outfits[: args.top_k]:
            items = ", ".join(f"{g.name} ({g.category})" for g in outfit.garments)
            print(
                f"  Rank {outfit.rank}: score={outfit.score:.4f} "
                f"(compat={outfit.compatibility:.4f}, rank={outfit.ranking:.4f}) "
                f"-> [{items}]"
            )

    print("\nTimings (seconds):")
    print(f"  model_load: {report.timings.model_load_s:.3f}s")
    print(
        "  feature_extraction_and_classification: "
        f"{report.timings.feature_extraction_and_classification_s:.3f}s"
    )
    print(f"  outfit_generation: {report.timings.outfit_generation_s:.6f}s")
    print(f"  outfit_ranking: {report.timings.outfit_ranking_s:.4f}s")
    print(f"  total_inference: {report.timings.total_s:.3f}s")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
