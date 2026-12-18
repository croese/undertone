/**
 * Measurements for staffs of separate parts (StaffModel.lines, M7c), shared by Staff.tsx and the VexFlow
 * renderer. No VexFlow here, so the Staff can size its box before the renderer has loaded.
 */
import type { LineNote, StaffLine } from './types';

/** Beats in each note value (bars are four beats). */
export const LINE_BEATS = { w: 4, h: 2, q: 1, '8': 0.5, '16': 0.25 } as const;

/** A note's length in beats, with its dot. */
export function lineBeats(n: Pick<LineNote, 'duration' | 'dots'>): number {
  return LINE_BEATS[n.duration] * (n.dots ? 1.5 : 1);
}

/** Room for the clef and key signature, before the first bar's notes. */
export const LINES_HEAD = 90;
/** About how wide a part's name is, in the renderer's 12px font. */
export const nameWidth = (name: string) => name.length * 6.5;

/**
 * Room before the first bar's notes: the clef and key signature, or the longest part name (written above the
 * stave from its left edge) if that's wider, so a high note in the first bar doesn't run into it.
 */
export function linesHead(lines: readonly StaffLine[]): number {
  return Math.max(LINES_HEAD, 24 + Math.max(0, ...lines.map((l) => nameWidth(l.name))));
}
/** Margins either side of the staves. */
const MARGINS = 30;
/** Room for each note: beamed eighths and sixteenths sit closer than quarters and longer notes. */
const PER_NOTE = { w: 34, h: 34, q: 34, '8': 26, '16': 22 } as const;
const MIN_BAR = 64;

/** The room each bar of a line needs for its notes. */
function roomPerBar(line: StaffLine): number[] {
  const room: number[] = [];
  let beat = 0;
  for (const n of line.notes) {
    const bar = Math.floor(beat / 4);
    // A label (M8a) needs its own width: about 7px a character in the 12px font, plus a gap.
    const label = Math.max(0, ...[n.above, n.below].map((t) => (t ? t.length * 7 + 8 : 0)));
    room[bar] = (room[bar] ?? 0) + Math.max(PER_NOTE[n.duration] + (n.dots ? 6 : 0), label);
    beat += lineBeats(n);
  }
  return room;
}

/** Each bar's natural width: room for the notes of its busiest part. */
export function barWidths(lines: readonly StaffLine[]): number[] {
  const perLine = lines.map(roomPerBar);
  const bars = Math.max(0, ...perLine.map((c) => c.length));
  return Array.from({ length: bars }, (_, b) =>
    Math.max(MIN_BAR, 16 + Math.max(0, ...perLine.map((c) => c[b] ?? 0))),
  );
}

/** The bars of each system, as [first, end) bar indices: one system unless `barsPerSystem` is given (M8b). */
export function systems(barCount: number, barsPerSystem?: number): [number, number][] {
  const per = barsPerSystem && barsPerSystem > 0 ? barsPerSystem : Math.max(1, barCount);
  const out: [number, number][] = [];
  for (let b = 0; b < Math.max(1, barCount); b += per) out.push([b, Math.min(barCount, b + per)]);
  return out;
}

/** The narrowest width the parts can be drawn at without their notes crowding: wider staffs scroll. */
export function minLinesWidth(lines: readonly StaffLine[], barsPerSystem?: number): number {
  const widths = barWidths(lines);
  return (
    MARGINS +
    linesHead(lines) +
    Math.max(
      0,
      ...systems(widths.length, barsPerSystem).map(([a, b]) =>
        widths.slice(a, b).reduce((x, y) => x + y, 0),
      ),
    )
  );
}

/**
 * Extra room between systems: numerals under a low bass note and a phrase label over the next system's first
 * note both reach into it (PR 21 review).
 */
export const SYSTEM_GAP = 60;

/** The staff's height for `count` parts, on `systemCount` systems. */
export function linesHeight(count: number, systemCount = 1): number {
  return 40 + systemCount * count * 100 + (systemCount - 1) * SYSTEM_GAP + 40;
}

/** How many systems the parts take. */
export function systemCount(lines: readonly StaffLine[], barsPerSystem?: number): number {
  return systems(barWidths(lines).length, barsPerSystem).length;
}
