import { pitchToMidi } from '../../../engine/pitch';
import type { Answer, Notation } from '../../../exercises/framework/types';

/** The whole octaves (C to C) around a played answer's notes; null for other answers. */
export function playRange(answer: Answer): [number, number] | null {
  const notes =
    answer.kind === 'notes'
      ? answer.midis
      : answer.kind === 'steps'
        ? answer.steps.flat()
        : answer.kind === 'satb'
          ? answer.columns.flat().flatMap((p) => (p ? [pitchToMidi(p)] : []))
          : answer.kind === 'counterpoint'
            ? answer.line.flatMap((p) => (p ? [pitchToMidi(p)] : []))
            : answer.kind === 'bassNumerals'
              ? answer.bass.map(pitchToMidi)
              : [];
  if (notes.length === 0) return null;
  const low = Math.min(...notes);
  const high = Math.max(...notes);
  return [low - (low % 12), high + ((12 - (high % 12)) % 12)];
}

/**
 * How wide to draw a prompt or feedback staff: rhythm and four-part chorales (M7) need room, and two-part
 * counterpoint (M7c) fills the width it has (scrolling when it needs more).
 */
export function staffWidth(staff: Notation, plain: number): number | undefined {
  if (staff.lines) return undefined;
  const voiced = staff.columns.some((c) => c.notes.some((n) => n.voice !== undefined));
  if (staff.rhythm || voiced) return 420;
  // Room for an accidental on every note of a scale (M9b): its last note ran off the staff.
  return staff.columns.length > 5 ? Math.max(plain, 64 + staff.columns.length * 44) : plain;
}
