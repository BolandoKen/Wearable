"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
    recentGarments,
    wardrobeStats,
    savedOutfits,
    savedOutfitIds,
    outfitFeedback,
    toggleSaveOutfit,
    setOutfitFeedback,
  } = useWardrobe();
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const isFeaturedSaved = savedOutfitIds.includes(MOCK_FEATURED_OUTFIT.id);
  const featuredFeedback = outfitFeedback[MOCK_FEATURED_OUTFIT.id] ?? null;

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
          outfit={MOCK_FEATURED_OUTFIT}
          isSaved={isFeaturedSaved}
          onViewOutfit={() => setIsDetailOpen(true)}
          onToggleSave={() =>
            toggleSaveOutfit(MOCK_FEATURED_OUTFIT.id, MOCK_FEATURED_OUTFIT)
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

        <div className={styles.recentGrid}>
          {recentGarments.map((garment) => (
            <GarmentCard key={garment.id} garment={garment} />
          ))}
        </div>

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
        outfit={MOCK_FEATURED_OUTFIT}
        isOpen={isDetailOpen}
        isSaved={isFeaturedSaved}
        feedback={featuredFeedback}
        onClose={() => setIsDetailOpen(false)}
        onToggleSave={() =>
          toggleSaveOutfit(MOCK_FEATURED_OUTFIT.id, MOCK_FEATURED_OUTFIT)
        }
        onFeedbackChange={(next) =>
          setOutfitFeedback(MOCK_FEATURED_OUTFIT.id, next, MOCK_FEATURED_OUTFIT)
        }
      />
    </AppShell>
  );
}
