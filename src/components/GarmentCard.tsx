import type { Garment } from "@/types/wardrobe";
import { GarmentImage } from "@/components/GarmentImage";
import styles from "./GarmentCard.module.css";

export interface GarmentCardProps {
  garment: Garment;
  layout?: "vertical" | "horizontal";
  metaMode?: "added" | "color";
  showAction?: boolean;
  onViewGarment?: (garment: Garment) => void;
}

export function GarmentCard({
  garment,
  layout = "vertical",
  metaMode = "added",
  showAction = false,
  onViewGarment,
}: GarmentCardProps) {
  const metaText =
    metaMode === "color"
      ? `${garment.category} · ${garment.color}`
      : `${garment.category}  ·  ${garment.addedLabel}`;

  return (
    <article
      className={`${styles.card} ${
        layout === "horizontal" ? styles.horizontal : styles.vertical
      }`}
    >
      <GarmentImage
        label={garment.placeholderLabel}
        className={
          layout === "horizontal" ? styles.imageHorizontal : styles.imageVertical
        }
      />
      <div className={styles.body}>
        <h3 className={styles.title}>{garment.name}</h3>
        <p className={styles.meta}>{metaText}</p>
        {showAction && (
          <button
            type="button"
            className={styles.actionLink}
            onClick={() => onViewGarment?.(garment)}
          >
            View garment →
          </button>
        )}
      </div>
    </article>
  );
}
