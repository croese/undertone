import { formatPitch, type Pitch, pitchToMidi } from '../engine/pitch';

/** Consecutive 5ths, octaves and unisons between any two voices (lowest first) of neighbouring chords. */
export function parallels(chords: readonly (readonly Pitch[])[]): string[] {
  const out: string[] = [];
  chords.slice(1).forEach((b, n) => {
    const a = chords[n] ?? [];
    for (let x = 0; x < a.length; x++)
      for (let y = x + 1; y < a.length; y++) {
        const four = [a[x], a[y], b[x], b[y]];
        const [a1, a2, b1, b2] = four.map((p) => (p ? pitchToMidi(p) : NaN));
        if (a1 === undefined || a2 === undefined || b1 === undefined || b2 === undefined) continue;
        if (a1 === b1 || a2 === b2) continue;
        const [before, after] = [(a2 - a1) % 12, (b2 - b1) % 12];
        if (before === after && (before === 0 || before === 7))
          out.push(four.map((p) => (p ? formatPitch(p) : '?')).join(' '));
      }
  });
  return out;
}
