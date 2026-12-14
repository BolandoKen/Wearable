"use client";

import { useRef } from "react";
import { ThumbsDown } from "lucide-react";
import { Bookmark, Heart, type JiggiconHandle } from "jiggicons-react";
import type { FeedbackState, Outfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { GarmentImage } from "@/components/GarmentImage";
import { useInViewOnce } from "@/hooks/useInViewOnce";
import animStyles from "@/styles/animations.module.css";
import styles from "./FeaturedOutfit.module.css";

export interface FeaturedOutfitProps {
  outfit: Outfit;
  isSaved: boolean;
  variant?: "overview" | "recommendation";
  feedback?: FeedbackState;
  onViewOutfit: () => void;
  onToggleSave: () => void;
  onFeedbackChange?: (next: FeedbackState) => void;
}

export function FeaturedOutfit({
  outfit,
  isSaved,
  variant = "overview",
  feedback = null,
  onViewOutfit,
  onToggleSave,
  onFeedbackChange,
}: FeaturedOutfitProps) {
  const { ref, hasEntered } = useInViewOnce<HTMLElement>();
  const bookmarkRef = useRef<JiggiconHandle>(null);
  const heartRef = useRef<JiggiconHandle>(null);
  const isRecommendation = variant === "recommendation";

  return (
    <article
      ref={ref}
      className={`${styles.card} ${animStyles.cardEntrance} ${
        hasEntered ? animStyles.cardEntranceVisible : ""
      }`}
    >
      <div className={styles.composition}>
        {outfit.garments.map((garment) => (
          <div key={garment.id} className={styles.garmentColumn}>
            <GarmentImage
              label={garment.placeholderLabel}
              imageUrl={garment.imageUrl}
              alt={garment.name}
              className={styles.garmentSlot}
            />
            {isRecommendation && (
              <p className={styles.garmentName}>{garment.name}</p>
            )}
          </div>
        ))}
      </div>

      <div className={styles.details}>
        <p className={styles.eyebrow}>{outfit.editorialTag}</p>
        <h3 className={styles.title}>{outfit.title}</h3>
        {isRecommendation ? (
          <>
            <p className={styles.compatibility}>
              Match score: {outfit.compatibilityPercent}%
            </p>
            {outfit.preferenceScore !== undefined &&
              outfit.preferenceScore !== null &&
              Math.abs(outfit.preferenceScore) > 1e-6 &&
              outfit.personalizedScore !== undefined &&
              outfit.personalizedScore !== null && (
                <p className={styles.description}>
                  Personalized rank score: {outfit.personalizedScore.toFixed(3)} (
                  {outfit.preferenceScore >= 0 ? "+" : ""}
                  {outfit.preferenceScore.toFixed(3)} preference)
                </p>
              )}
            {outfit.description &&
              outfit.description.trim() !== outfit.title.trim() && (
                <p className={styles.description}>{outfit.description}</p>
              )}
          </>
        ) : (
          <>
            {outfit.description &&
              outfit.description.trim() !== outfit.title.trim() && (
                <p className={styles.description}>{outfit.description}</p>
              )}
            <p className={styles.compatibility}>
              Match score: {outfit.compatibilityPercent}%
            </p>
          </>
        )}

        {isRecommendation ? (
          <div className={styles.recommendationActions}>
            <div className={styles.actionRow}>
              <Button
                variant="primary"
                aria-pressed={isSaved}
                onClick={() => {
                  if (!isSaved) {
                    bookmarkRef.current?.play();
                  }
                  onToggleSave();
                }}
              >
                <Bookmark
                  ref={bookmarkRef}
                  size={16}
                  variant={isSaved ? "solid" : "outline"}
                  animate="none"
                  sound={false}
                />
                <span>{isSaved ? "Saved" : "Save outfit"}</span>
              </Button>
              <Button variant="secondary" onClick={onViewOutfit}>
                View details
              </Button>
            </div>
            <div className={styles.actionRow}>
              <Button
                variant="secondary"
                selected={feedback === "like"}
                aria-pressed={feedback === "like"}
                onClick={() => {
                  const next = feedback === "like" ? null : "like";
                  if (next === "like") {
                    heartRef.current?.play();
                  }
                  onFeedbackChange?.(next);
                }}
              >
                <Heart
                  ref={heartRef}
                  size={16}
                  variant={feedback === "like" ? "solid" : "outline"}
                  animate="none"
                  sound={false}
                />
                <span>Like</span>
              </Button>
              <Button
                variant="secondary"
                selected={feedback === "dislike"}
                aria-pressed={feedback === "dislike"}
                onClick={() =>
                  onFeedbackChange?.(feedback === "dislike" ? null : "dislike")
                }
              >
                <ThumbsDown size={15} strokeWidth={1.6} aria-hidden="true" />
                <span>Dislike</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <Button variant="secondary" onClick={onViewOutfit}>
              View outfit
            </Button>
            <Button
              variant="secondary"
              selected={isSaved}
              aria-pressed={isSaved}
              onClick={() => {
                if (!isSaved) {
                  bookmarkRef.current?.play();
                }
                onToggleSave();
              }}
            >
              <Bookmark
                ref={bookmarkRef}
                size={16}
                variant={isSaved ? "solid" : "outline"}
                animate="none"
                sound={false}
              />
              <span>{isSaved ? "Saved" : "Save"}</span>
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}
