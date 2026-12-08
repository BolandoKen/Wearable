import styles from "./CompatibilityPanel.module.css";

export interface CompatibilityPanelProps {
  percentage: number;
  explanation: string;
}

export function CompatibilityPanel({
  percentage,
  explanation,
}: CompatibilityPanelProps) {
  return (
    <section className={styles.panel} aria-label="Outfit compatibility">
      <div className={styles.scoreColumn}>
        <p className={styles.score}>{percentage}%</p>
        <p className={styles.scoreLabel}>Match score</p>
      </div>
      <div className={styles.explanationColumn}>
        <h3 className={styles.heading}>How it scored</h3>
        <p className={styles.body}>{explanation}</p>
      </div>
    </section>
  );
}
