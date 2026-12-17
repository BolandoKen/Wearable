"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MoreHorizontal } from "lucide-react";
import type { Garment } from "@/types/wardrobe";
import { GarmentImage } from "@/components/GarmentImage";
import { useInViewOnce } from "@/hooks/useInViewOnce";
import animStyles from "@/styles/animations.module.css";
import styles from "./GarmentCard.module.css";

export interface GarmentCardProps {
  garment: Garment;
  layout?: "vertical" | "horizontal";
  metaMode?: "added" | "color" | "category";
  imageHeightVariant?: "overview" | "wardrobe";
  imageFit?: "cover" | "contain";
  showAction?: boolean;
  showMenu?: boolean;
  animationIndex?: number;
  onViewGarment?: (garment: Garment) => void;
  onEditGarment?: (garment: Garment) => void;
  onRemoveGarment?: (garment: Garment) => void;
}

export function GarmentCard({
  garment,
  layout = "vertical",
  metaMode = "added",
  imageHeightVariant = "overview",
  imageFit = "cover",
  showAction = false,
  showMenu = false,
  animationIndex = 0,
  onViewGarment,
  onEditGarment,
  onRemoveGarment,
}: GarmentCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const { hasEntered } = useInViewOnce(cardRef);

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutside = (event: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  const normalizedColor = garment.color?.trim() ?? "";
  const hasDisplayColor =
    normalizedColor.length > 0 &&
    normalizedColor.toLowerCase() !== "unspecified" &&
    normalizedColor.toLowerCase() !== "wardrobe item";

  const metaText =
    metaMode === "color"
      ? hasDisplayColor
        ? `${garment.category} · ${normalizedColor}`
        : garment.category
      : metaMode === "category"
        ? garment.category
        : `${garment.category}  ·  ${garment.addedLabel}`;

  const imageClass =
    layout === "horizontal"
      ? styles.imageHorizontal
      : imageHeightVariant === "wardrobe"
        ? styles.imageWardrobe
        : styles.imageVertical;

  const renderMenu = (visibilityClass: string) =>
    showMenu ? (
      <div className={`${styles.menuContainer} ${visibilityClass}`}>
        <button
          type="button"
          className={styles.menuButton}
          aria-label={`Actions for ${garment.name}`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <MoreHorizontal size={18} strokeWidth={1.6} aria-hidden="true" />
        </button>
        {menuOpen && (
          <div className={styles.menuDropdown} role="menu">
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                setMenuOpen(false);
                onEditGarment?.(garment);
              }}
            >
              Edit garment
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${styles.menuItem} ${styles.menuItemDanger}`}
              onClick={() => {
                setMenuOpen(false);
                onRemoveGarment?.(garment);
              }}
            >
              Remove garment
            </button>
          </div>
        )}
      </div>
    ) : null;

  const entranceStyle = {
    "--entrance-delay": `${(animationIndex % 6) * 50}ms`,
  } as CSSProperties;

  return (
    <article
      ref={cardRef}
      style={entranceStyle}
      className={`${styles.card} ${
        layout === "horizontal" ? styles.horizontal : styles.vertical
      } ${menuOpen ? styles.cardMenuOpen : ""} ${animStyles.cardEntrance} ${
        hasEntered ? animStyles.cardEntranceVisible : ""
      }`}
    >
      <GarmentImage
        label={garment.placeholderLabel}
        imageUrl={garment.imageUrl}
        alt={garment.name}
        className={imageClass}
        imageFit={imageFit}
      />
      <div className={styles.body}>
        <div className={styles.titleRow}>
          <h3 className={styles.title}>{garment.name}</h3>
          {renderMenu(styles.desktopMenu)}
        </div>
        <div className={styles.metaRow}>
          <p className={styles.meta}>{metaText}</p>
          {renderMenu(styles.mobileMenu)}
        </div>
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
