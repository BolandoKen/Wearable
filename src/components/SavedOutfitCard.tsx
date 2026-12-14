"use client";

import type { CSSProperties } from "react";
import type { Outfit, SavedOutfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { GarmentImage } from "@/components/GarmentImage";
import { useInViewOnce } from "@/hooks/useInViewOnce";
import animStyles from "@/styles/animations.module.css";
import styles from "./SavedOutfitCard.module.css";

export interface SavedOutfitCardProps {
  savedOutfit?: SavedOutfit;
  outfit?: Outfit;
  metaLabel?: string;
  actionLabel?: string;
  mobileLayout?: "split" | "stacked-action";
  animationIndex?: number;
  onViewOutfit: () => void;
  onRemove: () => void;
}

export function SavedOutfitCard({
  savedOutfit,
  outfit: directOutfit,
  metaLabel,
  actionLabel = "Remove",
  mobileLayout = "split",
  animationIndex = 0,
  onViewOutfit,
  onRemove,
}: SavedOutfitCardProps) {
  const { ref, hasEntered } = useInViewOnce<HTMLElement>();
  const outfit = directOutfit ?? savedOutfit?.outfit;
  if (!outfit) return null;

  const resolvedMetaLabel =
    metaLabel ??
    `${outfit.garments.length} ${
      outfit.garments.length === 1 ? "garment" : "garments"
    }`;

  const entranceStyle = {
    "--entrance-delay": `${(animationIndex % 6) * 50}ms`,
  } as CSSProperties;

  return (
    <article
      ref={ref}
      style={entranceStyle}
      className={`${styles.card} ${animStyles.cardEntrance} ${
        hasEntered ? animStyles.cardEntranceVisible : ""
      }`}
    >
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
          <span className={styles.countText}>{resolvedMetaLabel}</span>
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
          {actionLabel}
        </button>
      </div>

      {mobileLayout === "stacked-action" ? (
        <div className={styles.mobileStacked}>
          <div className={styles.desktopMeta}>
            <span className={styles.countText}>{resolvedMetaLabel}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className={styles.textAction}
              onClick={onViewOutfit}
            >
              View outfit →
            </button>
          </div>
          <Button variant="secondary" fullWidth onClick={onRemove}>
            {actionLabel}
          </Button>
        </div>
      ) : (
        <>
          <p className={styles.mobileCount}>{resolvedMetaLabel}</p>
          <div className={styles.mobileActions}>
            <Button variant="secondary" onClick={onViewOutfit}>
              View outfit
            </Button>
            <Button variant="secondary" onClick={onRemove}>
              {actionLabel}
            </Button>
          </div>
        </>
      )}
    </article>
  );
}
