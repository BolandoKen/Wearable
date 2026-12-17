"use client";

import { useState } from "react";
import styles from "./GarmentImage.module.css";

export interface GarmentImageProps {
  label: string;
  imageUrl?: string;
  alt?: string;
  className?: string;
  imageFit?: "cover" | "contain";
}

export function GarmentImage({
  label,
  imageUrl,
  alt,
  className = "",
  imageFit = "cover",
}: GarmentImageProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const lines = label.split("\n");
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;

  if (showImage && imageUrl) {
    return (
      <div className={`${styles.placeholder} ${className}`.trim()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={alt ?? lines.join(" ")}
          className={`${styles.realImage} ${
            imageFit === "contain" ? styles.containImage : ""
          }`.trim()}
          onError={() => setFailedUrl(imageUrl)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${styles.placeholder} ${className}`.trim()}
      role="img"
      aria-label={lines.join(" ")}
    >
      <svg
        className={styles.cross}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" />
        <line x1="100" y1="0" x2="0" y2="100" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={styles.label}>
        {lines.map((line, index) => (
          <span key={index} className={styles.labelLine}>
            {line}
          </span>
        ))}
      </span>
    </div>
  );
}
