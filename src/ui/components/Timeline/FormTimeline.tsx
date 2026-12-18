/**
 * A timeline of labelled spans (M8b): sections, phrases, cadences, a row each, scaled to the piece's length, with
 * the span sounding now highlighted and a playhead while it plays (`usePlayhead`). Spans of the first row can be
 * buttons (`onSelect`: play that section). A row of many short spans (chords, bar by bar) would be unreadable to
 * scale, so it's drawn as a chart instead: a line per span of the first row, a cell per bar. The span sounding in
 * the first row is also said in words, in a polite live region, so the highlight isn't the only signal.
 */
import {
  barOf,
  nowPlaying,
  spanAt,
  type Timeline,
  type TimelineRow,
} from '../../../engine/timeline';
import styles from './Timeline.module.css';

export interface FormTimelineProps {
  timeline: Timeline;
  /** The beat sounding now, or null. */
  beat: number | null;
  /** Click a span of the first row. */
  onSelect?: (index: number) => void;
  /** Spans of the first row to mark, e.g. the section a question asks about. */
  marked?: readonly number[];
  label?: string;
}

/** More spans than this in a row, and it's drawn as a chart. */
const CHART_FROM = 16;

/** Bars in a line of the chart: phrases go in fours, so a 12-bar blues is three lines, not ten and two. */
const CHART_BARS = 4;

function Track({
  row,
  first,
  timeline,
  beat,
  onSelect,
  marked,
}: {
  row: TimelineRow;
  first: boolean;
  timeline: Timeline;
  beat: number | null;
  onSelect?: (index: number) => void;
  marked: readonly number[];
}) {
  const pct = (b: number) => `${String((b / timeline.length) * 100)}%`;
  const current = beat === null ? -1 : spanAt(row, beat);
  return (
    <div className={styles.row}>
      <span className={styles.rowName}>{row.name}</span>
      <div className={styles.track}>
        <ol className={styles.spans} aria-label={row.name}>
          {row.spans.map((s, i) => {
            const isNow = i === current;
            const cls = [
              styles.span,
              isNow ? styles.now : '',
              first && marked.includes(i) ? styles.marked : '',
            ].join(' ');
            const text = s.detail ?? s.label;
            return (
              <li
                key={`${String(s.start)}-${s.label}`}
                className={cls}
                style={{ left: pct(s.start), width: pct(s.end - s.start) }}
                title={text}
              >
                {first && onSelect ? (
                  <button
                    type="button"
                    className={styles.spanButton}
                    aria-label={`Play ${text}`}
                    aria-current={isNow ? 'true' : undefined}
                    onClick={() => {
                      onSelect(i);
                    }}
                  >
                    {s.label}
                  </button>
                ) : (
                  <span aria-label={text} aria-current={isNow ? 'true' : undefined}>
                    {s.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        {beat !== null && (
          <div className={styles.playhead} style={{ left: pct(beat) }} aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

/**
 * A row of chords as a chart: lines of four bars for each span of `by` (named on its first line), a cell for each
 * bar, the chords in it.
 */
function Chart({
  row,
  by,
  timeline,
  beat,
}: {
  row: TimelineRow;
  by: TimelineRow;
  timeline: Timeline;
  beat: number | null;
}) {
  const nowBar = beat === null ? null : barOf(timeline, beat);
  return (
    <div className={styles.chart} role="table" aria-label={row.name}>
      {by.spans.map((line) => {
        const first = barOf(timeline, line.start);
        const last = barOf(timeline, line.end - 1e-9);
        const bars = Array.from({ length: last - first + 1 }, (_, i) => first + i);
        const lines = Array.from({ length: Math.ceil(bars.length / CHART_BARS) }, (_, i) =>
          bars.slice(i * CHART_BARS, (i + 1) * CHART_BARS),
        );
        return lines.map((group, g) => (
          <div
            key={`${String(line.start)}-${line.label}-${String(g)}`}
            className={styles.chartLine}
            role="row"
          >
            <span
              className={styles.rowName}
              role="rowheader"
              {...(g > 0
                ? {
                    'aria-label': `${line.label}, bars ${String(group[0])}–${String(group.at(-1))}`,
                  }
                : {})}
            >
              {g === 0 ? line.label : ''}
            </span>
            {group.map((bar) => {
              const inBar = row.spans.filter((s) => barOf(timeline, s.start) === bar);
              const isNow = bar === nowBar;
              return (
                <span
                  key={bar}
                  role="cell"
                  className={`${styles.bar} ${isNow ? styles.now : ''}`}
                  aria-label={`Bar ${String(bar)}: ${inBar.map((s) => s.detail ?? s.label).join(', ')}`}
                  aria-current={isNow ? 'true' : undefined}
                >
                  {inBar.map((s) => s.label).join(' ')}
                </span>
              );
            })}
          </div>
        ));
      })}
    </div>
  );
}

export function FormTimeline({ timeline, beat, onSelect, marked = [], label }: FormTimelineProps) {
  const [first] = timeline.rows;
  const now = nowPlaying(timeline, beat);
  return (
    <figure className={styles.timeline} aria-label={label ?? 'Timeline'}>
      {timeline.rows.map((row, r) =>
        r > 0 && first && row.spans.length > CHART_FROM ? (
          <Chart key={row.name} row={row} by={first} timeline={timeline} beat={beat} />
        ) : (
          <Track
            key={row.name}
            row={row}
            first={r === 0}
            timeline={timeline}
            beat={beat}
            {...(onSelect ? { onSelect } : {})}
            marked={marked}
          />
        ),
      )}
      <figcaption className={styles.nowText} aria-live="polite">
        {now.length > 0 ? `Now playing: ${now.join('; ')}` : ''}
      </figcaption>
    </figure>
  );
}
