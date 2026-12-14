"use client";

import { useRef, type CSSProperties } from "react";
import { Bookmark, type JiggiconHandle } from "jiggicons-react";
import type { Outfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { GarmentImage } from "@/components/GarmentImage";
import { useInViewOnce } from "@/hooks/useInViewOnce";
import animStyles from "@/styles/animations.module.css";
import styles from "./OutfitRecommendationCard.module.css";

export interface OutfitRecommendationCardProps {
  outfit: Outfit;
  isSaved: boolean;
  animationIndex?: number;
  onViewOutfit: () => void;
  onToggleSave: () => void;
}

export function OutfitRecommendationCard({
  outfit,
  isSaved,
  animationIndex = 0,
  onViewOutfit,
  onToggleSave,
}: OutfitRecommendationCardProps) {
  const { ref, hasEntered } = useInViewOnce<HTMLElement>();
  const desktopBookmarkRef = useRef<JiggiconHandle>(null);
  const mobileBookmarkRef = useRef<JiggiconHandle>(null);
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
          onClick={() => {
            if (!isSaved) {
              desktopBookmarkRef.current?.play();
            }
            onToggleSave();
          }}
        >
          <Bookmark
            ref={desktopBookmarkRef}
            size={15}
            variant={isSaved ? "solid" : "outline"}
            animate="none"
            sound={false}
          />
          <span>{isSaved ? "Saved" : "Save"}</span>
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
          onClick={() => {
            if (!isSaved) {
              mobileBookmarkRef.current?.play();
            }
            onToggleSave();
          }}
        >
          <Bookmark
            ref={mobileBookmarkRef}
            size={15}
            variant={isSaved ? "solid" : "outline"}
            animate="none"
            sound={false}
          />
          <span>{isSaved ? "Saved" : "Save"}</span>
        </Button>
      </div>
    </article>
  );
}
