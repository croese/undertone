/**
 * A weak spot's six-week trend as small bars (mistakes per week, oldest on the left). The numbers are
 * also in the accessible name, so the chart isn't the only way to read them.
 */
import styles from './WeakSpots.module.css';

const BAR = 8;
const GAP = 3;
const HEIGHT = 24;

export function Trend({ counts }: { counts: readonly number[] }) {
  const max = Math.max(1, ...counts);
  const width = counts.length * (BAR + GAP) - GAP;
  return (
    <svg
      className={styles.trend}
      width={width}
      height={HEIGHT}
      viewBox={`0 0 ${String(width)} ${String(HEIGHT)}`}
      role="img"
      aria-label={`Mistakes per week, oldest first: ${counts.join(', ')}`}
    >
      {counts.map((n, i) => {
        const h = n === 0 ? 1 : Math.max(3, (n / max) * HEIGHT);
        return (
          <rect
            key={i}
            x={i * (BAR + GAP)}
            y={HEIGHT - h}
            width={BAR}
            height={h}
            rx={1}
            className={n === 0 ? styles.empty : styles.bar}
          />
        );
      })}
    </svg>
  );
}
