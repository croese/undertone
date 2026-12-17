/**
 * Measurements for staffs of separate parts (StaffModel.lines, M7c), shared by Staff.tsx and the VexFlow
 * renderer. No VexFlow here, so the Staff can size its box before the renderer has loaded.
 */
import type { StaffLine } from './types';

/** Beats in each note value (bars are four beats). */
export const LINE_BEATS = { w: 4, h: 2, q: 1 } as const;

/** Room for the clef and key signature, before the first bar's notes. */
export const LINES_HEAD = 90;
/** Margins either side of the staves. */
const MARGINS = 30;
const PER_NOTE = 34;
const MIN_BAR = 64;

/** How many notes each bar of a line has. */
function notesPerBar(line: StaffLine): number[] {
  const counts: number[] = [];
  let beat = 0;
  for (const n of line.notes) {
    const bar = Math.floor(beat / 4);
    counts[bar] = (counts[bar] ?? 0) + 1;
    beat += LINE_BEATS[n.duration];
  }
  return counts;
}

/** Each bar's natural width: room for the notes of its busiest part. */
export function barWidths(lines: readonly StaffLine[]): number[] {
  const perLine = lines.map(notesPerBar);
  const bars = Math.max(0, ...perLine.map((c) => c.length));
  return Array.from({ length: bars }, (_, b) =>
    Math.max(MIN_BAR, 16 + Math.max(0, ...perLine.map((c) => c[b] ?? 0)) * PER_NOTE),
  );
}

/** The narrowest width the parts can be drawn at without their notes crowding: wider staffs scroll. */
export function minLinesWidth(lines: readonly StaffLine[]): number {
  return MARGINS + LINES_HEAD + barWidths(lines).reduce((a, b) => a + b, 0);
}

/** The staff's height for `count` parts. */
export function linesHeight(count: number): number {
  return 40 + count * 100 + 40;
}
