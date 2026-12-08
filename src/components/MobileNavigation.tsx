import Link from "next/link";
import {
  Bookmark,
  Columns2,
  Home,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { NavKey } from "@/components/Sidebar";
import styles from "./MobileNavigation.module.css";

export interface MobileNavigationProps {
  activeNav?: NavKey;
}

const MOBILE_NAV_ITEMS: Array<{
  key: NavKey;
  label: string;
  href: string;
  enabled: boolean;
  Icon: typeof Home;
}> = [
    { key: "overview", label: "Overview", href: "/", enabled: true, Icon: Home },
    {
      key: "wardrobe",
      label: "Wardrobe",
      href: "/wardrobe",
      enabled: true,
      Icon: Columns2,
    },
    {
      key: "recommendations",
      label: "For you",
      href: "/recommendations",
      enabled: true,
      Icon: Sparkles,
    },
    {
      key: "saved",
      label: "Saved",
      href: "/saved-outfits",
      enabled: true,
      Icon: Bookmark,
    },
    {
      key: "preferences",
      label: "Preferences",
      href: "#preferences",
      enabled: false,
      Icon: SlidersHorizontal,
    },
  ];

export function MobileNavigation({
  activeNav = "overview",
}: MobileNavigationProps) {
  return (
    <nav className={styles.bottomNav} aria-label="Mobile navigation">
      {MOBILE_NAV_ITEMS.map(({ key, label, href, enabled, Icon }) => {
        const isActive = key === activeNav;
        const content = (
          <>
            <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
            <span className={styles.label}>{label}</span>
          </>
        );

        if (enabled) {
          return (
            <Link
              key={key}
              href={href}
              className={`${styles.item} ${isActive ? styles.active : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              {content}
            </Link>
          );
        }

        return (
          <button
            key={key}
            type="button"
            className={styles.item}
            aria-disabled="true"
            title="Available in an upcoming phase"
          >
            {content}
          </button>
        );
      })}
    </nav>
  );
}
