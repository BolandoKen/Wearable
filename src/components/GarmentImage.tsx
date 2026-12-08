import styles from "./GarmentImage.module.css";

export interface GarmentImageProps {
  label: string;
  className?: string;
}

export function GarmentImage({ label, className = "" }: GarmentImageProps) {
  const lines = label.split("\n");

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
