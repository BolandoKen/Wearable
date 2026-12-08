import type { SavedOutfitSummary } from "@/types/wardrobe";
import { GarmentImage } from "@/components/GarmentImage";
import styles from "./SavedOutfitPreview.module.css";

export interface SavedOutfitPreviewProps {
  summary: SavedOutfitSummary;
  savedCountOffset?: number;
}

export function SavedOutfitPreview({
  summary,
  savedCountOffset = 0,
}: SavedOutfitPreviewProps) {
  const totalSaved = summary.totalSavedCount + savedCountOffset;

  return (
    <section className={styles.card} aria-label="Saved outfits preview">
      <GarmentImage
        label={summary.placeholderLabel}
        className={styles.thumbnail}
      />
      <div className={styles.copy}>
        <h3 className={styles.title}>{summary.title}</h3>
        <p className={styles.subtitle}>{summary.subtitle}</p>
        <span className={styles.link}>
          View all {totalSaved} saved outfits →
        </span>
      </div>
    </section>
  );
}
