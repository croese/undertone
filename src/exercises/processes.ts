/**
 * Original patterns for minimalist processes (M9d, ch. 35), random ones for the drill, and their versions on a staff.
 * Nothing here is quoted: Glass's and Reich's patterns are in copyright, so lessons name the pieces and play these.
 */
import { parsePitch, type Pitch, pitchToMidi } from '../engine/pitch';
import { type Stage } from '../engine/process';
import type { Duration } from '../engine/rhythm';
import { pick, type Rng } from './framework/rng';
import type { Notation, NotationMark } from './framework/types';

/** Pentatonic scales on C, F and G: no accidentals, and nothing clashes when a pattern meets itself. */
const SCALES = [
  'C4 D4 E4 G4 A4 C5 D5 E5',
  'C4 D4 F4 G4 A4 C5 D5 F5',
  'D4 E4 G4 A4 B4 D5 E5 G5',
].map((s) => s.split(' ').map(parsePitch));

/** A random pattern of up to eight notes (each scale has eight): all notes different, or (`repeats`) some coming back, never the same note twice running. */
export function randomPattern(rng: Rng, size: number, repeats = false): Pitch[] {
  const scale = pick(rng, SCALES);
  for (;;) {
    const out: Pitch[] = [];
    for (let i = 0; i < size; i++) {
      const near = scale.filter((p) => {
        const last = out.at(-1);
        return (
          p !== last &&
          (!last || Math.abs(pitchToMidi(p) - pitchToMidi(last)) <= 9) &&
          (repeats || !out.includes(p))
        );
      });
      if (near.length === 0) break;
      out.push(pick(rng, near));
    }
    if (out.length === size && (!repeats || new Set(out).size < size) && out[0] !== out.at(-1))
      return out;
  }
}

/** Steps (sixteenths when lengthening, else eighths) as note values. */
const VALUES: Record<number, Duration> = {
  1: { value: '16', dots: 0 },
  2: { value: '8', dots: 0 },
  4: { value: 'q', dots: 0 },
};
const EIGHTH: Duration = { value: '8', dots: 0 };

/** Versions one after another on a staff, each beamed as a group. */
export function stagesNotation(
  pattern: readonly Pitch[],
  stages: readonly Stage[],
  mark?: NotationMark,
): Notation {
  const lengthens = stages.some((s) => s.notes.some((n) => n.steps > 1));
  const groups = stages.map((s) =>
    s.notes.map((n) => ({
      notes: [{ pitch: pattern[n.index] as Pitch, ...(mark ? { mark } : {}) }],
      duration: lengthens ? (VALUES[n.steps] ?? EIGHTH) : EIGHTH,
    })),
  );
  let at = 0;
  const beams = groups.flatMap((g) => {
    const group = g.map((_, i) => at + i);
    at += g.length;
    return g[0]?.duration.value === 'q' ? [] : [group];
  });
  return { clef: 'treble', columns: groups.flat(), rhythm: { beams } };
}

/** A pattern in lesson text: notes, `r` for a rest, and `x` for a clap, one per step ("E4 G4 r A4", "x x r x"). */
export function parsePattern(text: string): (Pitch | 'x' | null)[] {
  return text
    .trim()
    .split(/\s+/)
    .map((t) => (t === 'r' ? null : t === 'x' ? 'x' : parsePitch(t)));
}
