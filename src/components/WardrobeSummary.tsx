import type { WardrobeStats } from "@/types/wardrobe";
import styles from "./WardrobeSummary.module.css";

export interface WardrobeSummaryProps {
  stats: WardrobeStats;
}

export function WardrobeSummary({ stats }: WardrobeSummaryProps) {
  return (
    <section className={styles.card} aria-label="Wardrobe summary">
      <h3 className={styles.title}>Your wardrobe, at a glance</h3>
      <p className={styles.subtitle}>
        {stats.totalGarments} garments &nbsp;·&nbsp; {stats.subtitle}
      </p>
      <ul className={styles.categories}>
        {stats.categories.map((category) => (
          <li key={category.label} className={styles.categoryItem}>
            {category.count} {category.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
