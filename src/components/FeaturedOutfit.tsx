import type { Outfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { GarmentImage } from "@/components/GarmentImage";
import styles from "./FeaturedOutfit.module.css";

export interface FeaturedOutfitProps {
  outfit: Outfit;
  isSaved: boolean;
  onViewOutfit: () => void;
  onToggleSave: () => void;
}

export function FeaturedOutfit({
  outfit,
  isSaved,
  onViewOutfit,
  onToggleSave,
}: FeaturedOutfitProps) {
  return (
    <article className={styles.card}>
      <div className={styles.composition}>
        {outfit.garments.map((garment) => (
          <GarmentImage
            key={garment.id}
            label={garment.placeholderLabel}
            className={styles.garmentSlot}
          />
        ))}
      </div>

      <div className={styles.details}>
        <p className={styles.eyebrow}>{outfit.editorialTag}</p>
        <h3 className={styles.title}>{outfit.title}</h3>
        <p className={styles.description}>{outfit.description}</p>
        <p className={styles.compatibility}>
          {outfit.compatibilityPercent}% compatible
        </p>

        <div className={styles.actions}>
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
      </div>
    </article>
  );
}
