import Link from "next/link";
import styles from "./Sidebar.module.css";

export type NavKey =
  | "overview"
  | "wardrobe"
  | "recommendations"
  | "saved"
  | "preferences";

export interface SidebarProps {
  activeNav?: NavKey;
  userName: string;
  accountLabel: string;
}

const NAV_ITEMS: Array<{ key: NavKey; label: string; href: string; enabled: boolean }> = [
  { key: "overview", label: "Overview", href: "/", enabled: true },
  { key: "wardrobe", label: "My Wardrobe", href: "/wardrobe", enabled: true },
  {
    key: "recommendations",
    label: "Recommendations",
    href: "/recommendations",
    enabled: true,
  },
  { key: "saved", label: "Saved Outfits", href: "/saved-outfits", enabled: true },
  {
    key: "preferences",
    label: "Preferences",
    href: "#preferences",
    enabled: false,
  },
];

export function Sidebar({
  activeNav = "overview",
  userName,
  accountLabel,
}: SidebarProps) {
  return (
    <aside className={styles.sidebar} aria-label="Primary navigation">
      <div className={styles.brand}>
        <span className={styles.brandTitle}>Wearable</span>
        <span className={styles.brandSubtitle}>YOUR PERSONAL WARDROBE</span>
      </div>

      <nav className={styles.nav}>
        {NAV_ITEMS.map((item) => {
          const isActive = item.key === activeNav;
          if (item.enabled) {
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`${styles.navItem} ${isActive ? styles.active : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          }
          return (
            <button
              key={item.key}
              type="button"
              className={styles.navItem}
              aria-disabled="true"
              title="Available in an upcoming phase"
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className={styles.account}>
        <div className={styles.divider} aria-hidden="true" />
        <p className={styles.userName}>{userName}</p>
        <p className={styles.accountLabel}>{accountLabel}</p>
      </div>
    </aside>
  );
}
