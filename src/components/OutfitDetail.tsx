"use client";

import { useEffect, useId, useRef } from "react";
import { ThumbsDown, X } from "lucide-react";
import { Bookmark, Heart, type JiggiconHandle } from "jiggicons-react";
import type { FeedbackState, Outfit } from "@/types/wardrobe";
import { Button } from "@/components/Button";
import { CompatibilityPanel } from "@/components/CompatibilityPanel";
import { GarmentCard } from "@/components/GarmentCard";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import styles from "./OutfitDetail.module.css";

export interface OutfitDetailProps {
  outfit: Outfit | null;
  isOpen: boolean;
  isSaved: boolean;
  feedback: FeedbackState;
  onClose: () => void;
  onToggleSave: () => void;
  onFeedbackChange: (next: FeedbackState) => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function OutfitDetail({
  outfit,
  isOpen,
  isSaved,
  feedback,
  onClose,
  onToggleSave,
  onFeedbackChange,
}: OutfitDetailProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const bookmarkRef = useRef<JiggiconHandle>(null);
  const heartRef = useRef<JiggiconHandle>(null);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen || !outfit) {
    return null;
  }

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.modalHeaderRegion}>
          <div className={styles.mobileTopBar}>
            <span className={styles.mobileBrand}>Wearable</span>
            <button
              type="button"
              className={styles.iconCloseButton}
              aria-label="Close outfit detail"
              onClick={onClose}
            >
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <header className={styles.header}>
            <div className={styles.headingGroup}>
              <p className={styles.eyebrow}>{outfit.detailEyebrow}</p>
              <h2 id={titleId} className={styles.title}>
                {outfit.title}
              </h2>
              <p className={styles.subtitle}>
                {outfit.garments.length} garments, all from your wardrobe.
              </p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              className={`${styles.iconCloseButton} ${styles.desktopCloseButton}`}
              aria-label="Close outfit detail"
              onClick={onClose}
            >
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.garmentGridDesktop}>
            {outfit.garments.map((garment) => (
              <div key={garment.id} className={styles.desktopGarmentItem}>
                <GarmentCard
                  garment={garment}
                  layout="vertical"
                  metaMode="color"
                  imageFit="contain"
                />
              </div>
            ))}
          </div>

          <div className={styles.garmentListMobile}>
            {outfit.garments.map((garment) => (
              <GarmentCard
                key={garment.id}
                garment={garment}
                layout="horizontal"
                metaMode="color"
                imageFit="contain"
              />
            ))}
          </div>

          <CompatibilityPanel
            percentage={outfit.compatibilityPercent}
            explanation={outfit.explanation}
            personalizedScore={outfit.personalizedScore}
            preferenceScore={outfit.preferenceScore}
          />

          <div className={styles.feedbackRow}>
            <p className={styles.feedbackPrompt}>
              Would you wear this combination?
            </p>
            <div className={styles.feedbackActions}>
              <Button
                variant="secondary"
                selected={feedback === "like"}
                aria-pressed={feedback === "like"}
                onClick={() => {
                  const next = feedback === "like" ? null : "like";
                  if (next === "like") {
                    heartRef.current?.play();
                  }
                  onFeedbackChange(next);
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
                  onFeedbackChange(feedback === "dislike" ? null : "dislike")
                }
              >
                <ThumbsDown size={15} strokeWidth={1.6} aria-hidden="true" />
                <span>Dislike</span>
              </Button>
            </div>
          </div>
        </div>

        <div className={styles.modalFooterRegion}>
          <div className={styles.divider} aria-hidden="true" />

          <footer className={styles.footer}>
            <Button
              variant="secondary"
              className={styles.footerCloseButton}
              onClick={onClose}
            >
              Close
            </Button>
            <Button
              variant="primary"
              className={styles.footerSaveButton}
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
          </footer>
        </div>
      </div>
    </div>
  );
}
