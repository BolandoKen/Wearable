import type { SavedOutfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { GarmentImage } from "@/components/GarmentImage";
import styles from "./SavedOutfitCard.module.css";

export interface SavedOutfitCardProps {
  savedOutfit: SavedOutfit;
  onViewOutfit: () => void;
  onRemove: () => void;
}

export function SavedOutfitCard({
  savedOutfit,
  onViewOutfit,
  onRemove,
}: SavedOutfitCardProps) {
  const { outfit } = savedOutfit;
  const countLabel = `${outfit.garments.length} ${
    outfit.garments.length === 1 ? "garment" : "garments"
  }`;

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

      <h3 className={styles.title}>{outfit.title}</h3>

      <div className={styles.desktopFooter}>
        <div className={styles.desktopMeta}>
          <span className={styles.countText}>{countLabel}</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className={styles.textAction}
            onClick={onViewOutfit}
          >
            View outfit →
          </button>
        </div>
        <button
          type="button"
          className={styles.removeTextAction}
          onClick={onRemove}
        >
          Remove
        </button>
      </div>

      <p className={styles.mobileCount}>{countLabel}</p>

      <div className={styles.mobileActions}>
        <Button variant="secondary" onClick={onViewOutfit}>
          View outfit
        </Button>
        <Button variant="secondary" onClick={onRemove}>
          Remove
        </Button>
      </div>
    </article>
  );
}
