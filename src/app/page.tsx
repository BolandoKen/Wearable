"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { FeaturedOutfit } from "@/components/FeaturedOutfit";
import { GarmentCard } from "@/components/GarmentCard";
import { OutfitDetail } from "@/components/OutfitDetail";
import { SavedOutfitPreview } from "@/components/SavedOutfitPreview";
import { WardrobeSummary } from "@/components/WardrobeSummary";
import { useWardrobe } from "@/context/WardrobeContext";
import { AppShell } from "@/layouts/AppShell";
import {
  MOCK_FEATURED_OUTFIT,
  MOCK_USER_PROFILE,
} from "@/mocks/overview";
import styles from "./page.module.css";

export default function OverviewPage() {
  const router = useRouter();
  const {
    garments,
    recentGarments,
    wardrobeStats,
    isLoadingWardrobe,
    wardrobeError,
    refreshWardrobe,
    savedOutfits,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    setOutfitFeedback,
  } = useWardrobe();
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const featuredOutfit = useMemo(() => {
    const garmentMap = new Map(garments.map((g) => [g.id, g]));
    return {
      ...MOCK_FEATURED_OUTFIT,
      garments: MOCK_FEATURED_OUTFIT.garments.map((snapshot) => {
        const live = garmentMap.get(snapshot.id);
        if (live) return live;
        return {
          ...snapshot,
          addedLabel: "Removed from wardrobe",
          placeholderLabel: `${snapshot.category.toUpperCase()}\nREMOVED`,
        };
      }),
    };
  }, [garments]);

  const isFeaturedSaved = savedOutfitIds.includes(featuredOutfit.id);
  const featuredFeedback = outfitFeedback[featuredOutfit.id] ?? null;

  return (
    <AppShell
      activeNav="overview"
      userName={MOCK_USER_PROFILE.fullName}
      accountLabel={MOCK_USER_PROFILE.accountLabel}
    >
      <header className={styles.pageHeader}>
        <div className={styles.greeting}>
          <p className={styles.eyebrow}>YOUR EVERYDAY, RECONSIDERED</p>
          <h1 className={styles.headline}>
            Good morning, {MOCK_USER_PROFILE.firstName}.
          </h1>
          <p className={styles.subheadline}>
            Fresh combinations. Already in your wardrobe.
          </p>
        </div>
        <div className={styles.headerAction}>
          <Button
            variant="primary"
            className={styles.generateButton}
            onClick={() => router.push("/recommendations")}
          >
            Generate Outfit
          </Button>
        </div>
      </header>

      <section className={styles.section} aria-labelledby="today-outfit-heading">
        <div className={styles.sectionHeader}>
          <h2 id="today-outfit-heading" className={styles.sectionTitle}>
            An outfit for today
          </h2>
          <Link
            href="/recommendations"
            className={`${styles.sectionLink} ${styles.desktopLink}`}
          >
            View recommendations →
          </Link>
        </div>

        <FeaturedOutfit
          outfit={featuredOutfit}
          isSaved={isFeaturedSaved}
          onViewOutfit={() => setIsDetailOpen(true)}
          onToggleSave={() =>
            toggleSaveOutfit(featuredOutfit.id, featuredOutfit)
          }
        />

        <Link
          href="/recommendations"
          className={`${styles.sectionLink} ${styles.mobileLink}`}
        >
          View recommendations →
        </Link>
      </section>

      <section className={styles.section} aria-labelledby="recent-added-heading">
        <div className={styles.sectionHeader}>
          <h2 id="recent-added-heading" className={styles.sectionTitle}>
            Recently added
          </h2>
          <Link
            href="/wardrobe"
            className={`${styles.sectionLink} ${styles.desktopLink}`}
          >
            View wardrobe →
          </Link>
        </div>

        {wardrobeError && recentGarments.length === 0 ? (
          <div className={styles.statusBox} role="alert">
            <p className={styles.statusText}>{wardrobeError}</p>
            <Button variant="secondary" onClick={() => void refreshWardrobe()}>
              Retry
            </Button>
          </div>
        ) : isLoadingWardrobe && recentGarments.length === 0 ? (
          <div className={styles.statusBox} aria-busy="true">
            <p className={styles.statusText}>Loading recent garments…</p>
          </div>
        ) : recentGarments.length === 0 ? (
          <div className={styles.statusBox}>
            <p className={styles.statusText}>
              Your wardrobe is empty. Add clothing to see recent pieces here.
            </p>
            <Button
              variant="secondary"
              onClick={() => router.push("/wardrobe")}
            >
              Go to My Wardrobe
            </Button>
          </div>
        ) : (
          <div className={styles.recentGrid}>
            {recentGarments.map((garment) => (
              <GarmentCard key={garment.id} garment={garment} />
            ))}
          </div>
        )}

        <Link
          href="/wardrobe"
          className={`${styles.sectionLink} ${styles.mobileLink}`}
        >
          View wardrobe →
        </Link>
      </section>

      <div className={styles.summaryRow}>
        <WardrobeSummary stats={wardrobeStats} />
        <SavedOutfitPreview savedOutfits={savedOutfits} />
      </div>

      <OutfitDetail
        outfit={featuredOutfit}
        isOpen={isDetailOpen}
        isSaved={isFeaturedSaved}
        feedback={featuredFeedback}
        onClose={() => setIsDetailOpen(false)}
        onToggleSave={() =>
          toggleSaveOutfit(featuredOutfit.id, featuredOutfit)
        }
        onFeedbackChange={(next) =>
          setOutfitFeedback(featuredOutfit.id, next, featuredOutfit)
        }
      />
    </AppShell>
  );
}
