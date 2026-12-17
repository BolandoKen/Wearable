"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/Button";
import { OutfitCardSkeleton } from "@/components/CardSkeletons";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitCard } from "@/components/SavedOutfitCard";
import { LOCAL_USER_PROFILE } from "@/constants/user";
import { useWardrobe } from "@/context/WardrobeContext";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { AppShell } from "@/layouts/AppShell";
import { getErrorMessage } from "@/services/apiClient";
import type { FeedbackState, Outfit } from "@/types/wardrobe";
import styles from "./page.module.css";

export default function PreferencesPage() {
  const {
    likedOutfits,
    isLoadingFeedback,
    feedbackError,
    refreshFeedback,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    setOutfitFeedback,
    resetFeedbackHistory,
  } = useWardrobe();

  const [isResetting, setIsResetting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [detailOutfitId, setDetailOutfitId] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = (message: string) => {
    setStatusNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 4000);
  };

  const handleToggleSave = async (outfitId: string) => {
    setActionError(null);
    try {
      await toggleSaveOutfit(outfitId);
    } catch (error) {
      setActionError(getErrorMessage(error, "Unable to update saved outfit."));
    }
  };

  const handleFeedback = async (outfitId: string, next: FeedbackState) => {
    setActionError(null);
    try {
      await setOutfitFeedback(outfitId, next);
      if (next === null) {
        showNotice("Feedback removed.");
      } else {
        showNotice("Preference updated.");
      }
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to update outfit feedback.")
      );
    }
  };

  const handleConfirmReset = async () => {
    setActionError(null);
    setIsResetting(true);
    try {
      await resetFeedbackHistory();
      setIsResetModalOpen(false);
      showNotice("Learned preferences cleared. Baseline recommendations restored.");
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to reset feedback history.")
      );
    } finally {
      setIsResetting(false);
    }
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
      userName={LOCAL_USER_PROFILE.fullName}
      accountLabel={LOCAL_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.headingGroup}>
          <p className={styles.eyebrow}>MAKE IT YOURS</p>
          <h1 className={styles.headline}>Preferences</h1>
          <p className={styles.subheadline}>
            Your likes and dislikes shape future outfit rankings.
          </p>
        </div>
      </header>

      {statusNotice && (
        <div className={styles.emptyLiked} role="status" aria-live="polite">
          <p className={styles.emptySubtitle}>{statusNotice}</p>
        </div>
      )}

      {actionError && (
        <div className={styles.emptyLiked} role="alert">
          <p className={styles.emptyTitle}>{actionError}</p>
        </div>
      )}

      <section
        className={styles.likedSection}
        aria-labelledby="previously-liked-heading"
      >
        <div className={styles.sectionHeader}>
          <h2 id="previously-liked-heading" className={styles.sectionTitle}>
            Previously liked
          </h2>
          <p className={styles.sectionMeta}>
            Your liked outfits stored in preference memory
          </p>
        </div>

        {feedbackError ? (
          <div className={styles.emptyLiked} role="alert">
            <p className={styles.emptyTitle}>{feedbackError}</p>
            <Button variant="secondary" onClick={() => void refreshFeedback()}>
              Retry
            </Button>
          </div>
        ) : isLoadingFeedback && likedOutfits.length === 0 ? (
          <div
            className={styles.likedGrid}
            aria-busy="true"
            aria-label="Loading liked outfits"
          >
            {Array.from({ length: 3 }, (_, index) => (
              <OutfitCardSkeleton key={index} />
            ))}
          </div>
        ) : likedOutfits.length === 0 ? (
          <div className={styles.emptyLiked}>
            <p className={styles.emptyTitle}>No liked outfits yet.</p>
            <p className={styles.emptySubtitle}>
              Like an outfit in Recommendations or Outfit Detail and it will
              appear here.
            </p>
          </div>
        ) : (
          <div className={styles.likedGrid}>
            {likedOutfits.map((liked, index) => (
              <SavedOutfitCard
                key={liked.id}
                outfit={liked.outfit}
                metaLabel="Liked"
                actionLabel="Unlike"
                mobileLayout="stacked-action"
                animationIndex={index}
                onViewOutfit={() => setDetailOutfitId(liked.id)}
                onRemove={() => void handleFeedback(liked.id, null)}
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
            Clear your like and dislike history to restore baseline outfit
            rankings. Your wardrobe and saved outfits stay as they are.
          </p>
        </div>
        <Button
          variant="secondary"
          className={styles.resetButton}
          disabled={feedbackCount === 0 || isResetting}
          onClick={() => setIsResetModalOpen(true)}
        >
          Reset learned preferences
        </Button>
      </section>

      <p className={styles.footerNote}>
        Preferences are learned from your outfit likes and dislikes using visual
        similarity. Recommendations use only the clothes you own.
      </p>

      <ResetConfirmationModal
        isOpen={isResetModalOpen}
        isResetting={isResetting}
        onCancel={() => {
          if (!isResetting) setIsResetModalOpen(false);
        }}
        onConfirm={() => void handleConfirmReset()}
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
            void handleToggleSave(activeDetailOutfit.id);
          }
        }}
        onFeedbackChange={(next) => {
          if (activeDetailOutfit) {
            void handleFeedback(activeDetailOutfit.id, next);
          }
        }}
      />
    </AppShell>
  );
}

interface ResetConfirmationModalProps {
  isOpen: boolean;
  isResetting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function ResetConfirmationModal({
  isOpen,
  isResetting,
  onCancel,
  onConfirm,
}: ResetConfirmationModalProps) {
  const titleId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isResetting) {
        event.preventDefault();
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isResetting, onCancel]);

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
            disabled={isResetting}
            onClick={onCancel}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <p className={styles.modalBody}>
          This will clear your like and dislike history and restore baseline
          outfit rankings. Your wardrobe garments and saved outfits will remain
          unchanged.
        </p>
        <div className={styles.modalActions}>
          <Button
            ref={cancelButtonRef}
            variant="secondary"
            disabled={isResetting}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={isResetting}
            onClick={onConfirm}
          >
            {isResetting ? "Clearing…" : "Clear feedback history"}
          </Button>
        </div>
      </div>
    </div>
  );
}
