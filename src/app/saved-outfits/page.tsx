"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/Button";
import { OutfitCardSkeleton } from "@/components/CardSkeletons";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitCard } from "@/components/SavedOutfitCard";
import { SavedOutfitsEmptyState } from "@/components/SavedOutfitsEmptyState";
import { LOCAL_USER_PROFILE } from "@/constants/user";
import { useWardrobe } from "@/context/WardrobeContext";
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

  const handleRemove = async (outfitId: string) => {
    setActionError(null);
    try {
      await removeSavedOutfit(outfitId);
    } catch (error) {
      setActionError(
        getErrorMessage(error, "Unable to remove saved outfit.")
      );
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
              <SavedOutfitCard
                key={savedOutfit.id}
                savedOutfit={savedOutfit}
                animationIndex={index}
                onViewOutfit={() => setDetailOutfitId(savedOutfit.id)}
                onRemove={() => void handleRemove(savedOutfit.id)}
              />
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
