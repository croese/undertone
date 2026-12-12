/**
 * A Roman numeral with figured bass stacked the way it's written by hand: V⁶₅ rather than "V6/5".
 * Screen readers get the one-line text ("V6/5").
 */
import type { RomanAnalysis } from '../../../engine/roman';
import styles from './RomanNumeral.module.css';

export function RomanNumeral({ analysis }: { analysis: RomanAnalysis }) {
  const { numeral, qualityMark, figures, text } = analysis;
  return (
    <span className={styles.rn} aria-label={text} role="text">
      <span aria-hidden="true">
        {numeral}
        {qualityMark ? <span className={styles.mark}>{qualityMark}</span> : null}
      </span>
      {figures.length > 0 ? (
        <span className={figures.length > 1 ? styles.stack : styles.single} aria-hidden="true">
          {figures.map((f) => (
            <span key={f}>{f}</span>
          ))}
        </span>
      ) : null}
    </span>
  );
}
