import animStyles from "@/styles/animations.module.css";
import styles from "./CardSkeletons.module.css";

export interface GarmentCardSkeletonProps {
  imageHeightVariant?: "overview" | "wardrobe";
}

export function GarmentCardSkeleton({
  imageHeightVariant = "overview",
}: GarmentCardSkeletonProps) {
  return (
    <div className={styles.garmentCard} aria-hidden="true">
      <div
        className={`${animStyles.skeletonBlock} ${
          imageHeightVariant === "wardrobe"
            ? styles.garmentImageWardrobe
            : styles.garmentImageOverview
        }`}
      />
      <div className={styles.garmentBody}>
        <div className={`${animStyles.skeletonBlock} ${styles.lineTitle}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.lineMeta}`} />
      </div>
    </div>
  );
}

export function OutfitCardSkeleton() {
  return (
    <div className={styles.outfitCard} aria-hidden="true">
      <div className={styles.thumbnails}>
        <div className={`${animStyles.skeletonBlock} ${styles.thumbnailSlot}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.thumbnailSlot}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.thumbnailSlot}`} />
      </div>
      <div className={styles.outfitMetaRow}>
        <div
          className={`${animStyles.skeletonBlock} ${styles.outfitTitleLine}`}
        />
        <div
          className={`${animStyles.skeletonBlock} ${styles.outfitMatchLine}`}
        />
      </div>
      <div className={styles.outfitFooterRow}>
        <div
          className={`${animStyles.skeletonBlock} ${styles.actionLineLeft}`}
        />
        <div
          className={`${animStyles.skeletonBlock} ${styles.actionLineRight}`}
        />
      </div>
    </div>
  );
}

export function FeaturedOutfitSkeleton() {
  return (
    <div className={styles.featuredCard} aria-hidden="true">
      <div className={styles.featuredComposition}>
        <div className={`${animStyles.skeletonBlock} ${styles.featuredSlot}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.featuredSlot}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.featuredSlot}`} />
      </div>
      <div className={styles.featuredDetails}>
        <div
          className={`${animStyles.skeletonBlock} ${styles.featuredEyebrow}`}
        />
        <div className={`${animStyles.skeletonBlock} ${styles.featuredTitle}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.featuredCopy}`} />
        <div className={`${animStyles.skeletonBlock} ${styles.featuredScore}`} />
        <div className={styles.featuredActions}>
          <div
            className={`${animStyles.skeletonBlock} ${styles.featuredButton}`}
          />
          <div
            className={`${animStyles.skeletonBlock} ${styles.featuredButton}`}
          />
        </div>
      </div>
    </div>
  );
}
