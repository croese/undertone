/**
 * The annotated playback engine's model (M8b; DECISIONS "M8b decisions"): a piece as labelled spans of time on
 * rows, such as sections, phrases, cadences or bars with their chords, that the UI draws as a timeline and
 * highlights while the piece plays.
 *
 * Times are in beats (quarter notes) from the start, so a timeline doesn't change with the tempo; `secondsPerBeat`
 * turns them into the seconds the sound is booked in. Following playback needs only the moment the sound
 * started (`AudioService.playTimed`'s `onStart`) and the clock: `beatAt` turns elapsed seconds into a beat and
 * `spanAt` finds what's sounding then. Pure, so the UI's follower is tested with a fake clock.
 */

/** One labelled stretch of time, [start, end) in beats. */
export interface TimelineSpan {
  start: number;
  end: number;
  /** Short, drawn in the box: "Verse 1", "a′", "HC", "I". */
  label: string;
  /** Longer, for screen readers and the "now playing" line: "Verse 1, bars 1–8, open (ends on V)". */
  detail?: string;
}

/** A row of spans, e.g. "Sections" or "Chords". Spans in order and not overlapping; gaps are allowed. */
export interface TimelineRow {
  name: string;
  spans: TimelineSpan[];
}

export interface Timeline {
  rows: TimelineRow[];
  /** Length in beats. */
  length: number;
  beatsPerBar: number;
  secondsPerBeat: number;
  /**
   * How many of the first rows say what's playing (default 1): overlapping phrases have a row each, and while
   * they overlap both are named.
   */
  nowRows?: number;
}

/** What's sounding at `beat` in the rows that say so (`nowRows`), in words. */
export function nowPlaying(t: Timeline, beat: number | null): string[] {
  if (beat === null) return [];
  return t.rows.slice(0, t.nowRows ?? 1).flatMap((row) => {
    const span = row.spans[spanAt(row, beat)];
    return span ? [span.detail ?? span.label] : [];
  });
}

/** The beat sounding `seconds` after the start; null before the start or after the end. */
export function beatAt(t: Timeline, seconds: number): number | null {
  const beat = seconds / t.secondsPerBeat;
  return beat < 0 || beat >= t.length ? null : beat;
}

/** The index of the span in `row` sounding at `beat`, or -1. */
export function spanAt(row: TimelineRow, beat: number): number {
  return row.spans.findIndex((s) => beat >= s.start && beat < s.end);
}

/** The bar a beat falls in, counted from 1. */
export const barOf = (t: Pick<Timeline, 'beatsPerBar'>, beat: number) =>
  Math.floor(beat / t.beatsPerBar) + 1;

/** "bar 5" or "bars 1–8": the bars a span covers. */
export function barsText(t: Pick<Timeline, 'beatsPerBar'>, s: Pick<TimelineSpan, 'start' | 'end'>) {
  const first = barOf(t, s.start);
  const last = barOf(t, Math.max(s.start, s.end - 1e-9));
  return first === last ? `bar ${String(first)}` : `bars ${String(first)}–${String(last)}`;
}

/**
 * Spans laid end to end from their lengths in beats: `sequence([['Verse', 32], ['Chorus', 32]])`. A label of
 * null leaves a gap (nothing marked there).
 */
export function sequence(
  parts: readonly (readonly [label: string | null, beats: number, detail?: string])[],
  from = 0,
): TimelineSpan[] {
  let at = from;
  const spans: TimelineSpan[] = [];
  for (const [label, beats, detail] of parts) {
    if (label !== null)
      spans.push({ start: at, end: at + beats, label, ...(detail ? { detail } : {}) });
    at += beats;
  }
  return spans;
}

/** Only the part of the timeline in [from, to), moved to start at 0 (a section played on its own). */
export function sliceTimeline(t: Timeline, from: number, to: number): Timeline {
  return {
    ...t,
    length: to - from,
    rows: t.rows.map((r) => ({
      name: r.name,
      spans: r.spans
        .filter((s) => s.end > from && s.start < to)
        .map((s) => ({
          ...s,
          start: Math.max(s.start, from) - from,
          end: Math.min(s.end, to) - from,
        })),
    })),
  };
}
