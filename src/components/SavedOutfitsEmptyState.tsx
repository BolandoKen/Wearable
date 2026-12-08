import Link from "next/link";
import styles from "./SavedOutfitsEmptyState.module.css";

export function SavedOutfitsEmptyState() {
  return (
    <div className={styles.wrapper}>
      <section
        className={styles.panel}
        aria-labelledby="saved-empty-heading"
      >
        <div className={styles.copy}>
          <h2 id="saved-empty-heading" className={styles.heading}>
            Your next favorite outfit starts here.
          </h2>
          <p className={styles.description}>
            Save a recommendation and it will be waiting here when you need it.
          </p>
        </div>
        <Link href="/recommendations" className={styles.cta}>
          Find an outfit
        </Link>
      </section>
    </div>
  );
}
