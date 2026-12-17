"use client";

import { useEffect } from "react";

let activeLockCount = 0;
let savedHtmlOverflow = "";
let savedBodyOverflow = "";

/**
 * Locks background page scrolling on both <html> and <body> while active.
 * Reference-counted so stacked modals do not prematurely unlock scrolling.
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;

    if (activeLockCount === 0) {
      savedHtmlOverflow = document.documentElement.style.overflow;
      savedBodyOverflow = document.body.style.overflow;
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        document.documentElement.style.overflow = savedHtmlOverflow;
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [isLocked]);
}
