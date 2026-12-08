import Link from "next/link";
import type { SavedOutfit } from "@/types/wardrobe";
import { GarmentImage } from "@/components/GarmentImage";
import styles from "./SavedOutfitPreview.module.css";

export interface SavedOutfitPreviewProps {
  savedOutfits: SavedOutfit[];
}

export function SavedOutfitPreview({ savedOutfits }: SavedOutfitPreviewProps) {
  const latest = savedOutfits[0];
  const totalSaved = savedOutfits.length;
  const firstGarment = latest?.outfit.garments[0];

  return (
    <section className={styles.card} aria-label="Saved outfits preview">
      <GarmentImage
        label={firstGarment?.placeholderLabel ?? "OUTFIT\nPREVIEW"}
        imageUrl={firstGarment?.imageUrl}
        alt={latest?.outfit.title ?? "Saved outfit preview"}
        className={styles.thumbnail}
      />
      <div className={styles.copy}>
        <h3 className={styles.title}>Saved for later</h3>
        <p className={styles.subtitle}>
          {latest
            ? `${latest.outfit.title}  ·  ${latest.outfit.garments.length} pieces`
            : "No saved outfits yet"}
        </p>
        <Link href="/saved-outfits" className={styles.link}>
          {totalSaved > 0
            ? `View all ${totalSaved} saved ${totalSaved === 1 ? "outfit" : "outfits"} →`
            : "Explore saved outfits →"}
        </Link>
      </div>
    </section>
  );
}
