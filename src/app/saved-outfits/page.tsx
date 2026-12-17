"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/Button";
import { OutfitCardSkeleton } from "@/components/CardSkeletons";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitCard } from "@/components/SavedOutfitCard";
import { SavedOutfitsEmptyState } from "@/components/SavedOutfitsEmptyState";
import { LOCAL_USER_PROFILE } from "@/constants/user";
import { useWardrobe } from "@/context/WardrobeContext";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { AppShell } from "@/layouts/AppShell";
import { getErrorMessage, isAbortError } from "@/services/apiClient";
import { listSavedOutfits } from "@/services/savedOutfits";
import type {
  FeedbackState,
  Outfit,
  SavedOutfit,
  SavedOutfitsSortOption,
} from "@/types/wardrobe";
import styles from "./page.module.css";

const BATCH_SIZE = 6;

export default function SavedOutfitsPage() {
  const {
    garments,
    savedOutfitIds,
    savedOutfitsVersion,
    savedOutfitsError,
    outfitFeedback,
    refreshSavedOutfits,
    toggleSaveOutfit,
    removeSavedOutfit,
    setOutfitFeedback,
  } = useWardrobe();

  const [sortBy, setSortBy] = useState<SavedOutfitsSortOption>("recent");
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [detailOutfitId, setDetailOutfitId] = useState<string | null>(null);

  const [items, setItems] = useState<SavedOutfit[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [listError, setListError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);
  const [removingOutfitId, setRemovingOutfitId] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const showNotice = (message: string) => {
    setFeedbackNotice(message);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setFeedbackNotice(null);
      noticeTimeoutRef.current = null;
    }, 4000);
  };

  const currentKey = `${sortBy}|${visibleCount}|${savedOutfitsVersion}`;
  const isLoadingList = loadedKey !== currentKey && listError === null;

  const runSavedQuery = useCallback(
    (key: string, signal?: AbortSignal) => {
      return listSavedOutfits(
        { sort: sortBy, offset: 0, limit: visibleCount },
        signal
      ).then(
        (result) => {
          setItems(result.items);
          setTotal(result.total);
          setHasMore(result.hasMore);
          setListError(null);
          setLoadedKey(key);
        },
        (error) => {
          if (isAbortError(error)) {
            return;
          }
          setListError(
            getErrorMessage(
              error,
              "Unable to load saved outfits from the backend."
            )
          );
          setLoadedKey(key);
        }
      );
    },
    [sortBy, visibleCount]
  );

  useEffect(() => {
    const controller = new AbortController();
    void runSavedQuery(currentKey, controller.signal);
    return () => controller.abort();
  }, [runSavedQuery, currentKey]);

  const resolvedItems = useMemo(() => {
    const garmentMap = new Map(garments.map((g) => [g.id, g]));
    return items.map((saved) => ({
      ...saved,
      outfit: {
        ...saved.outfit,
        garments: saved.outfit.garments.map((snapshot) => {
          const live = garmentMap.get(snapshot.id);
          return live ?? snapshot;
        }),
      },
    }));
  }, [items, garments]);

  const activeDetailOutfit: Outfit | null = useMemo(() => {
    if (!detailOutfitId) return null;
    return (
      resolvedItems.find((item) => item.id === detailOutfitId)?.outfit ?? null
    );
  }, [detailOutfitId, resolvedItems]);

  const handleRequestRemove = (outfitId: string) => {
    if (isRemoving) return;
    setActionError(null);
    setPendingRemoveId(outfitId);
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemoveId || isRemoving) return;
    const targetId = pendingRemoveId;
    setActionError(null);
    setIsRemoving(true);
    setRemovingOutfitId(targetId);

    try {
      await removeSavedOutfit(targetId);
      setPendingRemoveId(null);
      if (detailOutfitId === targetId) {
        setDetailOutfitId(null);
      }
    } catch (error) {
      setPendingRemoveId(null);
      setActionError(
        getErrorMessage(error, "Unable to remove saved outfit.")
      );
    } finally {
      setRemovingOutfitId(null);
      setIsRemoving(false);
    }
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
      if (next === "like") {
        showNotice("Liked. Saved to your preferences.");
      } else if (next === "dislike") {
        showNotice("Disliked. Saved to your preferences.");
      } else {
        showNotice("Feedback removed.");
      }
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to save outfit feedback.")
      );
    }
  };

  const handleRetry = () => {
    setActionError(null);
    setListError(null);
    void refreshSavedOutfits();
    void runSavedQuery(currentKey);
  };

  const effectiveError = listError ?? savedOutfitsError;
  const isEmpty = !isLoadingList && !effectiveError && total === 0;

  return (
    <AppShell
      activeNav="saved"
      userName={LOCAL_USER_PROFILE.fullName}
      accountLabel={LOCAL_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.headingGroup}>
          <p className={styles.eyebrow}>YOUR PERSONAL ROTATION</p>
          <h1 className={styles.headline}>Saved Outfits</h1>
          <p className={styles.subheadline}>
            The combinations you want to wear again.
          </p>
        </div>
        {!isEmpty && (
          <div className={styles.headerAction}>
            <Link href="/recommendations" className={styles.exploreLink}>
              Explore recommendations
            </Link>
          </div>
        )}
      </header>

      {feedbackNotice && (
        <div className={styles.noticeBar} role="status" aria-live="polite">
          <p className={styles.noticeText}>{feedbackNotice}</p>
        </div>
      )}

      {actionError && (
        <div className={styles.toolbar} role="alert">
          <p className={styles.showingText}>{actionError}</p>
          <Button variant="secondary" onClick={() => setActionError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {effectiveError ? (
        <div className={styles.footerBar} role="alert">
          <p className={styles.showingText}>{effectiveError}</p>
          <Button variant="secondary" onClick={handleRetry}>
            Retry
          </Button>
        </div>
      ) : isLoadingList && resolvedItems.length === 0 ? (
        <section
          className={styles.grid}
          aria-label="Loading saved outfits"
          aria-busy="true"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <OutfitCardSkeleton key={index} />
          ))}
        </section>
      ) : isEmpty ? (
        <SavedOutfitsEmptyState />
      ) : (
        <>
          <div className={styles.toolbar}>
            <p className={styles.countHeading}>
              {total} saved {total === 1 ? "outfit" : "outfits"}
            </p>

            <div className={styles.sortWrapper}>
              <select
                value={sortBy}
                onChange={(event) => {
                  setSortBy(event.target.value as SavedOutfitsSortOption);
                  setVisibleCount(BATCH_SIZE);
                }}
                aria-label="Sort saved outfits"
                className={styles.sortSelect}
              >
                <option value="recent">Sort: Recently saved</option>
                <option value="oldest">Sort: Oldest saved</option>
                <option value="name-asc">Sort: Outfit name (A–Z)</option>
              </select>
              <ChevronDown
                size={16}
                strokeWidth={1.6}
                className={styles.sortIcon}
                aria-hidden="true"
              />
            </div>
          </div>

          <section
            className={styles.grid}
            aria-label="Saved outfit collection"
            aria-busy={isLoadingList}
          >
            {resolvedItems.map((savedOutfit, index) => (
              <div
                key={savedOutfit.id}
                className={`${styles.cardWrapper} ${
                  removingOutfitId === savedOutfit.id ? styles.cardExiting : ""
                }`}
              >
                <SavedOutfitCard
                  savedOutfit={savedOutfit}
                  animationIndex={index}
                  onViewOutfit={() => setDetailOutfitId(savedOutfit.id)}
                  onRemove={() => handleRequestRemove(savedOutfit.id)}
                />
              </div>
            ))}
          </section>

          <div className={styles.footerBar}>
            <p className={styles.showingText}>
              Showing {resolvedItems.length} of {total}{" "}
              {total === 1 ? "outfit" : "outfits"}
            </p>

            {hasMore && (
              <>
                <button
                  type="button"
                  className={styles.viewMoreDesktop}
                  onClick={() => setVisibleCount((prev) => prev + BATCH_SIZE)}
                >
                  View more ↓
                </button>
                <Button
                  variant="secondary"
                  fullWidth
                  className={styles.viewMoreMobile}
                  onClick={() => setVisibleCount((prev) => prev + BATCH_SIZE)}
                >
                  View more ↓
                </Button>
              </>
            )}
          </div>
        </>
      )}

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
            if (savedOutfitIds.includes(activeDetailOutfit.id)) {
              handleRequestRemove(activeDetailOutfit.id);
            } else {
              void handleToggleSave(activeDetailOutfit.id);
            }
          }
        }}
        onFeedbackChange={(next) => {
          if (activeDetailOutfit) {
            void handleFeedback(activeDetailOutfit.id, next);
          }
        }}
      />

      <RemoveSavedOutfitModal
        isOpen={Boolean(pendingRemoveId)}
        isRemoving={isRemoving}
        onCancel={() => {
          if (!isRemoving) setPendingRemoveId(null);
        }}
        onConfirm={() => void handleConfirmRemove()}
      />
    </AppShell>
  );
}

interface RemoveSavedOutfitModalProps {
  isOpen: boolean;
  isRemoving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function RemoveSavedOutfitModal({
  isOpen,
  isRemoving,
  onCancel,
  onConfirm,
}: RemoveSavedOutfitModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isRemoving) {
        event.preventDefault();
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isRemoving, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className={styles.modalBackdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isRemoving) {
          onCancel();
        }
      }}
    >
      <div
        className={styles.modalDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            Remove saved outfit?
          </h2>
          <button
            type="button"
            className={styles.modalClose}
            aria-label="Close confirmation"
            disabled={isRemoving}
            onClick={onCancel}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <p id={descriptionId} className={styles.modalBody}>
          This outfit will be removed from your saved collection.
        </p>
        <div className={styles.modalActions}>
          <Button
            ref={cancelButtonRef}
            variant="secondary"
            disabled={isRemoving}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            className={styles.destructiveButton}
            disabled={isRemoving}
            onClick={onConfirm}
          >
            {isRemoving ? "Removing…" : "Remove outfit"}
          </Button>
        </div>
      </div>
    </div>
  );
}
