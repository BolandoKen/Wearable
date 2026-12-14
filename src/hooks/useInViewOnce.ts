"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Observes when an element first enters the viewport and stays true thereafter.
 * Prevents entrance animations from re-triggering on subsequent re-renders.
 */
export function useInViewOnce<T extends HTMLElement>(
  externalRef?: RefObject<T | null>
): {
  ref: RefObject<T | null>;
  hasEntered: boolean;
} {
  const internalRef = useRef<T | null>(null);
  const targetRef = externalRef ?? internalRef;
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    if (hasEntered) {
      return;
    }

    const element = targetRef.current;
    if (!element) {
      return;
    }

    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const frame = window.requestAnimationFrame(() => {
        setHasEntered(true);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setHasEntered(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.05,
        rootMargin: "0px 0px -16px 0px",
      }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [hasEntered, targetRef]);

  return { ref: targetRef, hasEntered };
}
