import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import styles from "./MobileHeader.module.css";

export function MobileHeader() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        Wearable
      </Link>
      <Link
        href="/preferences"
        className={styles.preferencesButton}
        aria-label="Preferences"
      >
        <SlidersHorizontal size={22} strokeWidth={1.6} aria-hidden="true" />
      </Link>
    </header>
  );
}
