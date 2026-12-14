/** Helpers shared by the generators: param parsing, spelling played notes, and naming staff positions. */
import { z } from 'zod';
import { type Clef, staffPosition } from '../../engine/notation';
import type { CheckResult } from '../framework/types';
import {
  formatPitch,
  letterIndex,
  midiToPitchCandidates,
  parsePitch,
  type Pitch,
  pitchToMidi,
} from '../../engine/pitch';

/** Validate params with a zod schema, throwing a readable message (drill.ts adds the file and tier). */
export function parseWith<S extends z.ZodType>(schema: S, params: unknown): z.infer<S> {
  const parsed = schema.safeParse(params);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
}

/** "an eighth note", "a 16th note", "a quarter note". */
export function withArticle(noun: string): string {
  return `${/^(?:[aeiou]|8|11|18)/i.test(noun) ? 'an' : 'a'} ${noun}`;
}

export function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function isPitchText(t: string): boolean {
  try {
    parsePitch(t);
    return true;
  } catch {
    return false;
  }
}

/**
 * Spell a played note like the expected ones where possible: the exact expected pitch if it sounds the
 * same, else, when it's within a whole step of one, a spelling with the same or a nearby letter (a wrong
 * note next to G♯ shows as G or A, not A𝄫; next to G, G♭ rather than F♯). Further away, the plainest
 * spelling (C4, not B♯3).
 */
export function spellLike(midi: number, like: readonly Pitch[]): Pitch {
  const exact = like.find((p) => pitchToMidi(p) === midi);
  if (exact) return exact;
  const candidates = midiToPitchCandidates(midi);
  const near = like.filter((p) => Math.abs(pitchToMidi(p) - midi) <= 2);
  const nextTo = (c: Pitch) =>
    near.some((p) => Math.abs(letterIndex(c.letter) - letterIndex(p.letter)) <= 1);
  // A natural next to an expected note (F next to E), else the same letter with one accidental (G♭
  // next to G, not F♯), else any spelling with a neighbouring letter (A next to G♯, not B𝄫).
  const nearLetter =
    candidates.find((c) => c.accidental === 0 && nextTo(c)) ??
    candidates.find(
      (c) => Math.abs(c.accidental) <= 1 && near.some((p) => p.letter === c.letter),
    ) ??
    candidates.find(nextTo);
  return nearLetter ?? (candidates[0] as Pitch);
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

/**
 * Where a staff position is, in words, counting lines and spaces from the bottom as the book does (ch. 1.2):
 * -4 → "the 1st line", 1 → "the 3rd space", 5 → "the space above the staff", -6 → "the 1st ledger line below".
 */
export function positionName(position: number): string {
  if (position >= -4 && position <= 4) {
    const fromBottom = position + 4;
    if (fromBottom % 2 === 0) {
      const n = fromBottom / 2;
      return `the ${ORDINALS[n] ?? ''} line${n === 0 ? ' (bottom)' : n === 4 ? ' (top)' : ''}`;
    }
    return `the ${ORDINALS[(fromBottom - 1) / 2] ?? ''} space`;
  }
  if (position === 5) return 'the space above the staff';
  if (position === -5) return 'the space below the staff';
  const above = position > 0;
  const beyond = Math.abs(position) - 4; // 2 = 1st ledger line, 3 = space beyond it, 4 = 2nd ledger line…
  const ledger = Math.floor(beyond / 2);
  const where = above ? 'above' : 'below';
  const nth = ORDINALS[ledger - 1] ?? `${ledger}th`;
  return beyond % 2 === 0
    ? `the ${nth} ledger line ${where}`
    : `the space ${where} the ${nth} ledger line`;
}

/** Line and space letters from the bottom, the usual memory aid for each clef (book ch. 1.2). */
export const CLEF_LETTERS: Record<Clef, { lines: string; spaces: string }> = {
  treble: { lines: 'E G B D F', spaces: 'F A C E' },
  bass: { lines: 'G B D F A', spaces: 'A C E G' },
  alto: { lines: 'F A C E G', spaces: 'G B D F' },
  tenor: { lines: 'D F A C E', spaces: 'E G B D' },
};

/** "the 1st space (treble clef spaces, bottom to top: F A C E)" when on the staff; just the place otherwise. */
export function whereOnStaff(p: Pitch, clef: Clef): string {
  const pos = staffPosition(p, clef);
  const place = positionName(pos);
  if (Math.abs(pos) > 4) return place;
  // "(top)"/"(bottom)" and the memory aid would be two brackets in a row; the aid says it anyway.
  const plain = place.replace(/ \((top|bottom)\)$/, '');
  const kind = pos % 2 === 0 ? 'lines' : 'spaces';
  return `${plain} (${clef} clef ${kind}, bottom to top: ${CLEF_LETTERS[clef][kind]})`;
}

/** The range a small MIDI keyboard covers without its octave buttons (the KeyStep 37's default, C3–C6). */
export const COMFORT_RANGE = [48, 84] as const;

/**
 * When a played answer is wrong because a note came out in the wrong octave, and the written note is
 * outside C3–C6, add a hint about the octave buttons: a small keyboard may simply not reach it.
 * `expected` and `played` are compared note by note (each sorted low to high within a step).
 */
export function withOctaveHint(
  result: CheckResult,
  expected: readonly number[],
  played: readonly number[],
): CheckResult {
  if (result.correct) return result;
  const [low, high] = COMFORT_RANGE;
  const i = expected.findIndex((e, j) => {
    const p = played[j];
    return p !== undefined && p !== e && (p - e) % 12 === 0 && (e < low || e > high);
  });
  if (i === -1) return result;
  const want = expected[i] as number;
  const down = (played[i] as number) > want;
  const name = formatPitch(midiToPitchCandidates(want)[0] as Pitch);
  const hint = down
    ? `If your keyboard doesn't reach down to ${name}, use its octave-down button (or Z on the computer keyboard).`
    : `If your keyboard doesn't reach up to ${name}, use its octave-up button (or X on the computer keyboard).`;
  return {
    ...result,
    feedback: { ...result.feedback, message: `${result.feedback.message} ${hint}` },
  };
}
