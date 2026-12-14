/**
 * Grading tapped rhythms and calibrating tap latency (M5b; DECISIONS.md "M5 decisions"). Pure: times are
 * seconds on any one clock, with the rhythm (or the first click) wherever the caller puts it.
 *
 * Grading is tempo-relative: a tap counts for a note when it lands within an eighth of a beat of it (at
 * least 35 ms, so fast tempos stay possible). Consecutive notes are at least a sixteenth (a quarter of a
 * beat) apart in the drills, so the windows never overlap and each tap can belong to one note only.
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

/** Match taps to the notes' onsets (both in seconds, same clock, latency already removed). */
export function gradeTaps(
  onsets: readonly number[],
  taps: readonly number[],
  beatSeconds: number,
): TapGrade {
  const window = tapWindow(beatSeconds);
  // Every (tap, note) pair within the window, closest first; each note and tap is used once.
  const pairs: { tap: number; onset: number; distance: number }[] = [];
  taps.forEach((t, ti) => {
    onsets.forEach((o, oi) => {
      const distance = Math.abs(t - o);
      if (distance <= window + 1e-9) pairs.push({ tap: ti, onset: oi, distance });
    });
  });
  pairs.sort((a, b) => a.distance - b.distance);
  const tapOf = new Map<number, number>();
  const usedTaps = new Set<number>();
  for (const p of pairs) {
    if (tapOf.has(p.onset) || usedTaps.has(p.tap)) continue;
    tapOf.set(p.onset, p.tap);
    usedTaps.add(p.tap);
  }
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
