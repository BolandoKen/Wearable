"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/Button";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitCard } from "@/components/SavedOutfitCard";
import { SavedOutfitsEmptyState } from "@/components/SavedOutfitsEmptyState";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import { MOCK_USER_PROFILE } from "@/mocks/overview";
import type { Outfit, SavedOutfitsSortOption } from "@/types/wardrobe";
import styles from "./page.module.css";

const BATCH_SIZE = 6;

export default function SavedOutfitsPage() {
  const {
    savedOutfits,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    removeSavedOutfit,
    setOutfitFeedback,
  } = useWardrobe();

  const [sortBy, setSortBy] = useState<SavedOutfitsSortOption>("recent");
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [detailOutfitId, setDetailOutfitId] = useState<string | null>(null);

  const sortedOutfits = useMemo(() => {
    return [...savedOutfits].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime()
          );
        case "name-asc":
          return a.outfit.title.localeCompare(b.outfit.title);
        case "recent":
        default:
          return (
            new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
          );
      }
    });
  }, [savedOutfits, sortBy]);

  const visibleOutfits = sortedOutfits.slice(0, visibleCount);
  const hasMore = visibleOutfits.length < sortedOutfits.length;

  const activeDetailOutfit: Outfit | null = useMemo(() => {
    if (!detailOutfitId) return null;
    return (
      savedOutfits.find((item) => item.id === detailOutfitId)?.outfit ?? null
    );
  }, [detailOutfitId, savedOutfits]);

  const isEmpty = savedOutfits.length === 0;

  return (
    <AppShell
      activeNav="saved"
      userName={MOCK_USER_PROFILE.fullName}
      accountLabel={MOCK_USER_PROFILE.accountLabel}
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

      {isEmpty ? (
        <SavedOutfitsEmptyState />
      ) : (
        <>
          <div className={styles.toolbar}>
            <p className={styles.countHeading}>
              {savedOutfits.length} saved{" "}
              {savedOutfits.length === 1 ? "outfit" : "outfits"}
            </p>

            <div className={styles.sortWrapper}>
              <select
                value={sortBy}
                onChange={(event) =>
                  setSortBy(event.target.value as SavedOutfitsSortOption)
                }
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
          >
            {visibleOutfits.map((savedOutfit) => (
              <SavedOutfitCard
                key={savedOutfit.id}
                savedOutfit={savedOutfit}
                onViewOutfit={() => setDetailOutfitId(savedOutfit.id)}
                onRemove={() => removeSavedOutfit(savedOutfit.id)}
              />
            ))}
          </section>

          <div className={styles.footerBar}>
            <p className={styles.showingText}>
              Showing {visibleOutfits.length} of {sortedOutfits.length}{" "}
              {sortedOutfits.length === 1 ? "outfit" : "outfits"}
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
