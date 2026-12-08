import type { ReactNode } from "react";
import { MobileHeader } from "@/components/MobileHeader";
import { MobileNavigation } from "@/components/MobileNavigation";
import { Sidebar, type NavKey } from "@/components/Sidebar";
import styles from "./AppShell.module.css";

export interface AppShellProps {
  activeNav?: NavKey;
  userName: string;
  accountLabel: string;
  children: ReactNode;
}

export function AppShell({
  activeNav = "overview",
  userName,
  accountLabel,
  children,
}: AppShellProps) {
  return (
    <div className={styles.shell}>
      <Sidebar
        activeNav={activeNav}
        userName={userName}
        accountLabel={accountLabel}
      />
      <div className={styles.contentColumn}>
        <MobileHeader />
        <main className={styles.main}>{children}</main>
        <MobileNavigation activeNav={activeNav} />
      </div>
    </div>
  );
}
