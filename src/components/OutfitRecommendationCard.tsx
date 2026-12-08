import type { Outfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { GarmentImage } from "@/components/GarmentImage";
import styles from "./OutfitRecommendationCard.module.css";

export interface OutfitRecommendationCardProps {
  outfit: Outfit;
  isSaved: boolean;
  onViewOutfit: () => void;
  onToggleSave: () => void;
}

export function OutfitRecommendationCard({
  outfit,
  isSaved,
  onViewOutfit,
  onToggleSave,
}: OutfitRecommendationCardProps) {
  return (
    <article className={styles.card}>
      <div className={styles.thumbnails}>
        {outfit.garments.map((garment) => (
          <GarmentImage
            key={garment.id}
            label={garment.placeholderLabel}
            imageUrl={garment.imageUrl}
            alt={garment.name}
            className={styles.thumbnailSlot}
          />
        ))}
      </div>

      <div className={styles.metaRow}>
        <h3 className={styles.title}>{outfit.title}</h3>
        <span className={styles.matchText}>
          {outfit.compatibilityPercent}% match
        </span>
      </div>

      <div className={styles.desktopFooter}>
        <button
          type="button"
          className={styles.textAction}
          onClick={onViewOutfit}
        >
          View outfit →
        </button>
        <button
          type="button"
          className={`${styles.textAction} ${isSaved ? styles.savedAction : ""}`}
          aria-pressed={isSaved}
          onClick={onToggleSave}
        >
          {isSaved ? "Saved" : "Save"}
        </button>
      </div>

      <div className={styles.mobileActions}>
        <Button variant="secondary" onClick={onViewOutfit}>
          View outfit
        </Button>
        <Button
          variant="secondary"
          selected={isSaved}
          aria-pressed={isSaved}
          onClick={onToggleSave}
        >
          {isSaved ? "Saved" : "Save"}
        </Button>
      </div>
    </article>
  );
}
