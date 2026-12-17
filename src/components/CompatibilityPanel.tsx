import styles from "./CompatibilityPanel.module.css";

export interface CompatibilityPanelProps {
  percentage: number;
  explanation: string;
  personalizedScore?: number | null;
  preferenceScore?: number | null;
}

export function CompatibilityPanel({
  percentage,
  explanation,
  personalizedScore,
  preferenceScore,
}: CompatibilityPanelProps) {
  const showPersonalized =
    preferenceScore !== undefined &&
    preferenceScore !== null &&
    Math.abs(preferenceScore) > 1e-6 &&
    personalizedScore !== undefined &&
    personalizedScore !== null;

  return (
    <section className={styles.panel} aria-label="Outfit compatibility">
      <div className={styles.scoreColumn}>
        <p className={styles.score}>{percentage}%</p>
        <p className={styles.scoreLabel}>Match score</p>
        {showPersonalized && (
          <p className={styles.personalizedMeta}>
            Rank {personalizedScore.toFixed(3)}
          </p>
        )}
      </div>
      <div className={styles.explanationColumn}>
        <h3 className={styles.heading}>How it scored</h3>
        <p className={styles.body}>{explanation}</p>
      </div>
    </section>
  );
}
