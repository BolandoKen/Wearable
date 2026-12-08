import { SlidersHorizontal } from "lucide-react";
import styles from "./MobileHeader.module.css";

export function MobileHeader() {
  return (
    <header className={styles.header}>
      <span className={styles.brand}>Wearable</span>
      <button
        type="button"
        className={styles.preferencesButton}
        aria-label="Preferences"
        aria-disabled="true"
        title="Available in an upcoming phase"
      >
        <SlidersHorizontal size={22} strokeWidth={1.6} aria-hidden="true" />
      </button>
    </header>
  );
}
