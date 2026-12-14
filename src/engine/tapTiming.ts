/**
 * Grading tapped rhythms and calibrating tap latency (M5b; DECISIONS.md "M5 decisions"). Pure: times are
 * seconds on any one clock, with the rhythm (or the first click) wherever the caller puts it.
 *
 * Grading is tempo-relative: a tap counts for a note when it lands within an eighth of a beat of it (at
 * least 35 ms, so fast tempos stay possible). Neighbouring windows can overlap: a compound-meter sixteenth
 * is a sixth of a beat after the note before it, less than two windows. So taps are matched to notes in
 * order (the first tap to the first note it can reach, never crossing), choosing the matching that hits the
 * most notes and then has the smallest total error. A steady tapper who is late by most of a window is
 * graded on their own notes, not shifted onto the next ones.
 */

/** How far (seconds) a tap may be from its note: ⅛ of a beat, at least 35 ms. */
export function tapWindow(beatSeconds: number): number {
  return Math.max(beatSeconds / 8, 0.035);
}

export interface TapMatch {
  onset: number;
  /** The tap that hit this note, or null if none did. */
  tap: number | null;
  /** tap − onset in seconds (positive = late), or null. */
  error: number | null;
}

export interface TapGrade {
  matches: TapMatch[];
  /** Taps that hit no note. */
  extra: number[];
  window: number;
  /** Mean error of the hits (positive = late on average), or null with none. */
  meanError: number | null;
  /** Every note hit and no extra taps. */
  correct: boolean;
}

/**
 * The order-preserving matching of taps to onsets (within `window`) with the most matches, then the
 * smallest total |error|: note index → tap index. Dynamic programming over both lists in time order, like
 * an edit distance: each step skips a note (missed), skips a tap (extra) or pairs them.
 */
function matchInOrder(
  onsets: readonly number[],
  taps: readonly number[],
  window: number,
): Map<number, number> {
  const notes = onsets.map((t, i) => ({ t, i })).sort((x, y) => x.t - y.t);
  const hits = taps.map((t, i) => ({ t, i })).sort((x, y) => x.t - y.t);
  const width = hits.length + 1;
  // count/error at a * width + b: the best for the first a notes and the first b taps.
  const count = new Array<number>((notes.length + 1) * width).fill(0);
  const error = new Array<number>((notes.length + 1) * width).fill(0);
  const get = (arr: number[], a: number, b: number) => arr[a * width + b] ?? 0;
  /** The pair (a-1, b-1)'s error if it's within the window, or null. */
  const pair = (a: number, b: number): number | null => {
    const e = Math.abs((hits[b - 1]?.t ?? 0) - (notes[a - 1]?.t ?? 0));
    return e <= window + 1e-9 ? e : null;
  };
  /** Is (c1, e1) better than (c2, e2)? More hits first, then less error. */
  const better = (c1: number, e1: number, c2: number, e2: number) =>
    c1 > c2 || (c1 === c2 && e1 < e2 - 1e-12);
  for (let a = 0; a <= notes.length; a++) {
    for (let b = 0; b <= hits.length; b++) {
      if (a === 0 && b === 0) continue;
      let c = -1;
      let e = 0;
      if (a > 0) [c, e] = [get(count, a - 1, b), get(error, a - 1, b)];
      if (b > 0 && better(get(count, a, b - 1), get(error, a, b - 1), c, e)) {
        [c, e] = [get(count, a, b - 1), get(error, a, b - 1)];
      }
      const pe = a > 0 && b > 0 ? pair(a, b) : null;
      if (pe !== null) {
        const pc = get(count, a - 1, b - 1) + 1;
        const pr = get(error, a - 1, b - 1) + pe;
        if (better(pc, pr, c, e)) [c, e] = [pc, pr];
      }
      count[a * width + b] = c;
      error[a * width + b] = e;
    }
  }
  // Walk back from the end to read off the pairs.
  const tapOf = new Map<number, number>();
  let a = notes.length;
  let b = hits.length;
  while (a > 0 && b > 0) {
    const pe = pair(a, b);
    if (
      pe !== null &&
      get(count, a, b) === get(count, a - 1, b - 1) + 1 &&
      Math.abs(get(error, a, b) - get(error, a - 1, b - 1) - pe) < 1e-9
    ) {
      tapOf.set(notes[a - 1]?.i ?? 0, hits[b - 1]?.i ?? 0);
      a--;
      b--;
    } else if (
      get(count, a, b) === get(count, a - 1, b) &&
      get(error, a, b) === get(error, a - 1, b)
    ) {
      a--;
    } else {
      b--;
    }
  }
  return tapOf;
}

/** Match taps to the notes' onsets (both in seconds, same clock, latency already removed). */
export function gradeTaps(
  onsets: readonly number[],
  taps: readonly number[],
  beatSeconds: number,
): TapGrade {
  const window = tapWindow(beatSeconds);
  const tapOf = matchInOrder(onsets, taps, window);
  const usedTaps = new Set(tapOf.values());
  const matches = onsets.map((onset, oi) => {
    const ti = tapOf.get(oi);
    const tap = ti === undefined ? null : (taps[ti] as number);
    return { onset, tap, error: tap === null ? null : tap - onset };
  });
  const errors = matches.flatMap((m) => (m.error === null ? [] : [m.error]));
  const extra = taps.filter((_, ti) => !usedTaps.has(ti));
  return {
    matches,
    extra,
    window,
    meanError: errors.length > 0 ? errors.reduce((a, b) => a + b, 0) / errors.length : null,
    correct: extra.length === 0 && matches.every((m) => m.tap !== null),
  };
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

export interface LatencyEstimate {
  /** How late taps land after the click they belong to, in ms (negative = early). */
  offsetMs: number;
  /** Median distance from that offset, in ms: how steady the taps were. */
  spreadMs: number;
  /** Taps used. */
  count: number;
}

/** Fewest taps an estimate needs. */
export const MIN_CALIBRATION_TAPS = 6;

/**
 * Tap latency from tapping along to clicks: each tap belongs to the nearest click within half a beat; the
 * first `skip` clicks are left out (the tapper is still finding the beat). The median ignores stray taps.
 * Null with fewer than MIN_CALIBRATION_TAPS.
 */
export function estimateLatency(
  clicks: readonly number[],
  taps: readonly number[],
  beatSeconds: number,
  skip = 2,
): LatencyEstimate | null {
  const byClick = new Map<number, number>();
  for (const t of taps) {
    let best = -1;
    clicks.forEach((c, i) => {
      if (best < 0 || Math.abs(t - c) < Math.abs(t - (clicks[best] as number))) best = i;
    });
    const click = clicks[best];
    if (click === undefined || best < skip || Math.abs(t - click) >= beatSeconds / 2) continue;
    // One tap per click: keep the closest.
    const kept = byClick.get(best);
    if (kept === undefined || Math.abs(t - click) < Math.abs(kept - click)) byClick.set(best, t);
  }
  const offsets = [...byClick].map(([i, t]) => t - (clicks[i] as number));
  if (offsets.length < MIN_CALIBRATION_TAPS) return null;
  const offset = median(offsets);
  return {
    offsetMs: offset * 1000,
    spreadMs: median(offsets.map((o) => Math.abs(o - offset))) * 1000,
    count: offsets.length,
  };
}
