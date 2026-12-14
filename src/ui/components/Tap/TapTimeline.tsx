/**
 * Taps against the rhythm (M5b feedback): a timeline of beats and bars, each note with its window, and
 * each tap as a mark. Shapes as well as colours tell hits (●) from misses (○ a note with no tap, ✕ a tap
 * with no note); a list underneath says the same in words.
 */
import type { TapFeedback } from '../../../exercises/framework/types';
import styles from './Tap.module.css';

const WIDTH = 600;
const HEIGHT = 70;
const PAD = 16;
const LINE_Y = 40;

const ms = (s: number) => `${String(Math.round(Math.abs(s) * 1000))} ms`;

export function TapTimeline({ taps }: { taps: TapFeedback }) {
  const start = -taps.beatSeconds / 2;
  const end = taps.seconds + taps.window;
  const x = (t: number) => PAD + ((t - start) / (end - start)) * (WIDTH - PAD * 2);
  const beats = Math.round(taps.seconds / taps.beatSeconds);
  const hits = taps.notes.filter((n) => n.tap !== null).length;
  const summary = `${String(hits)} of ${String(taps.notes.length)} notes in time${
    taps.extra.length > 0
      ? `, ${String(taps.extra.length)} extra ${taps.extra.length === 1 ? 'tap' : 'taps'}`
      : ''
  }.`;
  return (
    <figure className={styles.timeline}>
      <svg viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`} aria-hidden="true">
        {Array.from({ length: beats + 1 }, (_, b) => {
          const bar = b % taps.beatsPerBar === 0;
          return (
            <line
              key={`beat-${String(b)}`}
              className={bar ? styles.bar : styles.beat}
              x1={x(b * taps.beatSeconds)}
              x2={x(b * taps.beatSeconds)}
              y1={bar ? 14 : 24}
              y2={LINE_Y + 14}
            />
          );
        })}
        <line className={styles.axis} x1={PAD} x2={WIDTH - PAD} y1={LINE_Y} y2={LINE_Y} />
        {taps.notes.map((n, i) => (
          <g key={`note-${String(i)}`}>
            <rect
              className={styles.window}
              x={x(n.onset - taps.window)}
              width={x(n.onset + taps.window) - x(n.onset - taps.window)}
              y={LINE_Y - 9}
              height={18}
              rx={3}
            />
            {n.tap === null ? (
              <circle className={styles.missed} cx={x(n.onset)} cy={LINE_Y} r={6} />
            ) : (
              <>
                <line
                  className={styles.onset}
                  x1={x(n.onset)}
                  x2={x(n.onset)}
                  y1={LINE_Y - 9}
                  y2={LINE_Y + 9}
                />
                <circle className={styles.hit} cx={x(n.tap)} cy={LINE_Y} r={5} />
              </>
            )}
          </g>
        ))}
        {taps.extra.map((t, i) => {
          const cx = Math.min(Math.max(x(t), PAD), WIDTH - PAD);
          return (
            <path
              key={`extra-${String(i)}`}
              className={styles.extra}
              d={`M${String(cx - 5)} ${String(LINE_Y - 5)} l10 10 m0 -10 l-10 10`}
            />
          );
        })}
      </svg>
      <figcaption className={styles.caption}>
        <span>{summary}</span>{' '}
        <span className={styles.legend}>
          ● your tap, in time · ○ a note with no tap · ✕ a tap with no note · shaded: ±
          {ms(taps.window)}
        </span>
      </figcaption>
    </figure>
  );
}
