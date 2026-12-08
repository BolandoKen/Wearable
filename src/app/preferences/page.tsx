"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/Button";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitCard } from "@/components/SavedOutfitCard";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { MOCK_USER_PROFILE } from "@/mocks/overview";
import type {
  ColorPreference,
  Outfit,
  StylePreference,
} from "@/types/wardrobe";
import styles from "./page.module.css";

const STYLE_OPTIONS: StylePreference[] = [
  "Minimal",
  "Casual",
  "Classic",
  "Tailored",
  "Sporty",
  "Relaxed",
];

const COLOR_OPTIONS: ColorPreference[] = [
  "Black",
  "White",
  "Gray",
  "Navy",
  "Beige",
  "Olive",
];

function setsMatch<T>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

export default function PreferencesPage() {
  const {
    preferences,
    likedOutfits,
    savedOutfitIds,
    outfitFeedback,
    updatePreferences,
    toggleSaveOutfit,
    setOutfitFeedback,
    resetFeedbackHistory,
  } = useWardrobe();

  const [draftStyles, setDraftStyles] = useState<StylePreference[]>(
    preferences.styles
  );
  const [draftColors, setDraftColors] = useState<ColorPreference[]>(
    preferences.colors
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [detailOutfitId, setDetailOutfitId] = useState<string | null>(null);

  const hasUnsavedChanges = useMemo(
    () =>
      !setsMatch(draftStyles, preferences.styles) ||
      !setsMatch(draftColors, preferences.colors),
    [draftStyles, draftColors, preferences.styles, preferences.colors]
  );

  const toggleStyle = (style: StylePreference) => {
    setSavedNotice(false);
    setDraftStyles((prev) =>
      prev.includes(style) ? prev.filter((s) => s !== style) : [...prev, style]
    );
  };

  const toggleColor = (color: ColorPreference) => {
    setSavedNotice(false);
    setDraftColors((prev) =>
      prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]
    );
  };

  const handleSavePreferences = () => {
    updatePreferences({
      styles: draftStyles,
      colors: draftColors,
    });
    setSavedNotice(true);
  };

  const activeDetailOutfit: Outfit | null = useMemo(() => {
    if (!detailOutfitId) return null;
    return (
      likedOutfits.find((item) => item.id === detailOutfitId)?.outfit ?? null
    );
  }, [detailOutfitId, likedOutfits]);

  const feedbackCount = Object.values(outfitFeedback).filter(Boolean).length;

  return (
    <AppShell
      activeNav="preferences"
      userName={MOCK_USER_PROFILE.fullName}
      accountLabel={MOCK_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.headingGroup}>
          <p className={styles.eyebrow}>MAKE IT YOURS</p>
          <h1 className={styles.headline}>Preferences</h1>
          <p className={styles.subheadline}>
            A little direction for a more personal edit.
          </p>
        </div>
        <div className={styles.desktopSaveAction}>
          {hasUnsavedChanges && (
            <span className={styles.unsavedHint}>Unsaved changes</span>
          )}
          {savedNotice && !hasUnsavedChanges && (
            <span className={styles.savedHint} role="status">
              Preferences saved
            </span>
          )}
          <Button variant="primary" onClick={handleSavePreferences}>
            Save preferences
          </Button>
        </div>
      </header>

      <div className={styles.preferencesGrid}>
        <section
          className={styles.prefCard}
          aria-labelledby="preferred-styles-heading"
        >
          <h2 id="preferred-styles-heading" className={styles.cardTitle}>
            Preferred styles
          </h2>
          <p className={styles.cardSubtitle}>
            Choose the styles you reach for most.
          </p>
          <div className={styles.chipGroup} role="group" aria-label="Preferred styles">
            {STYLE_OPTIONS.map((style) => {
              const isSelected = draftStyles.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  className={`${styles.chip} ${
                    isSelected ? styles.chipSelected : ""
                  }`}
                  aria-pressed={isSelected}
                  onClick={() => toggleStyle(style)}
                >
                  {isSelected && (
                    <Check size={14} strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>{style}</span>
                </button>
              );
            })}
          </div>
          <p className={styles.cardHelper}>
            Select more than one. You can change these anytime.
          </p>
        </section>

        <section
          className={styles.prefCard}
          aria-labelledby="preferred-colors-heading"
        >
          <h2 id="preferred-colors-heading" className={styles.cardTitle}>
            Preferred colors
          </h2>
          <p className={styles.cardSubtitle}>
            Choose the tones you feel best in.
          </p>
          <div className={styles.chipGroup} role="group" aria-label="Preferred colors">
            {COLOR_OPTIONS.map((color) => {
              const isSelected = draftColors.includes(color);
              return (
                <button
                  key={color}
                  type="button"
                  className={`${styles.chip} ${
                    isSelected ? styles.chipSelected : ""
                  }`}
                  aria-pressed={isSelected}
                  onClick={() => toggleColor(color)}
                >
                  {isSelected && (
                    <Check size={14} strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>{color}</span>
                </button>
              );
            })}
          </div>
          <p className={styles.cardHelper}>
            Select more than one. You can change these anytime.
          </p>
        </section>
      </div>

      <section
        className={styles.likedSection}
        aria-labelledby="previously-liked-heading"
      >
        <div className={styles.sectionHeader}>
          <h2 id="previously-liked-heading" className={styles.sectionTitle}>
            Previously liked
          </h2>
          <p className={styles.sectionMeta}>
            Your liked outfits from this session
          </p>
        </div>

        {likedOutfits.length === 0 ? (
          <div className={styles.emptyLiked}>
            <p className={styles.emptyTitle}>No liked outfits yet.</p>
            <p className={styles.emptySubtitle}>
              Like an outfit in Recommendations or Outfit Detail and it will
              appear here.
            </p>
          </div>
        ) : (
          <div className={styles.likedGrid}>
            {likedOutfits.map((liked) => (
              <SavedOutfitCard
                key={liked.id}
                outfit={liked.outfit}
                metaLabel="Liked"
                actionLabel="Unlike"
                mobileLayout="stacked-action"
                onViewOutfit={() => setDetailOutfitId(liked.id)}
                onRemove={() => setOutfitFeedback(liked.id, null)}
              />
            ))}
          </div>
        )}
      </section>

      <section
        className={styles.resetPanel}
        aria-labelledby="reset-preferences-heading"
      >
        <div className={styles.resetCopy}>
          <h2 id="reset-preferences-heading" className={styles.cardTitle}>
            Start with a clean slate
          </h2>
          <p className={styles.cardSubtitle}>
            Clear your like and dislike history. Your wardrobe and saved outfits
            stay as they are.
          </p>
        </div>
        <Button
          variant="secondary"
          className={styles.resetButton}
          disabled={feedbackCount === 0}
          onClick={() => setIsResetModalOpen(true)}
        >
          Reset learned preferences
        </Button>
      </section>

      <p className={styles.footerNote}>
        Preferences are stored in temporary UI state. Recommendations use only
        the clothes you own.
      </p>

      <div className={styles.mobileSaveAction}>
        {hasUnsavedChanges && (
          <p className={styles.unsavedHint}>Unsaved changes</p>
        )}
        {savedNotice && !hasUnsavedChanges && (
          <p className={styles.savedHint} role="status">
            Preferences saved
          </p>
        )}
        <Button variant="primary" fullWidth onClick={handleSavePreferences}>
          Save preferences
        </Button>
      </div>

      <ResetConfirmationModal
        isOpen={isResetModalOpen}
        onCancel={() => setIsResetModalOpen(false)}
        onConfirm={() => {
          resetFeedbackHistory();
          setIsResetModalOpen(false);
        }}
      />

      <OutfitDetail
        outfit={activeDetailOutfit}
        isOpen={Boolean(activeDetailOutfit)}
        isSaved={
          activeDetailOutfit
            ? savedOutfitIds.includes(activeDetailOutfit.id)
            : false
        }
        feedback={
          activeDetailOutfit
            ? (outfitFeedback[activeDetailOutfit.id] ?? null)
            : null
        }
        onClose={() => setDetailOutfitId(null)}
        onToggleSave={() => {
          if (activeDetailOutfit) {
            toggleSaveOutfit(activeDetailOutfit.id, activeDetailOutfit);
          }
        }}
        onFeedbackChange={(next) => {
          if (activeDetailOutfit) {
            setOutfitFeedback(activeDetailOutfit.id, next, activeDetailOutfit);
          }
        }}
      />
    </AppShell>
  );
}

interface ResetConfirmationModalProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function ResetConfirmationModal({
  isOpen,
  onCancel,
  onConfirm,
}: ResetConfirmationModalProps) {
  const titleId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className={styles.modalBackdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        className={styles.modalDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            Reset learned preferences?
          </h2>
          <button
            type="button"
            className={styles.modalClose}
            aria-label="Close confirmation"
            onClick={onCancel}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <p className={styles.modalBody}>
          This will clear your like and dislike history. Your wardrobe garments,
          saved outfits, and selected styles and colors will remain unchanged.
        </p>
        <div className={styles.modalActions}>
          <Button ref={cancelButtonRef} variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            Clear feedback history
          </Button>
        </div>
      </div>
    </div>
  );
}
