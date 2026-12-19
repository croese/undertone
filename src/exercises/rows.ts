/**
 * Tone rows on the staff and in sound (M9d, ch. 34), for the row drills and the tone-row tool. A row says nothing about
 * octaves, so the app chooses: `rowPitches` keeps every form between C4 and B4, where only the notes' names count;
 * `rowMelody` gives a row a shape (each note the nearest way from the last) and its forms the same shape kept, turned
 * over or reversed, which can be heard.
 */
import { type MelodyNote, melodyStaffLine } from '../engine/melody';
import { mod, pitchClass, type Pitch, pitchToMidi, spellMidiWithLetter } from '../engine/pitch';
import { spellPcs } from '../engine/setTheory';
import { isBackwards, isInverted, type RowForm } from '../engine/toneRow';
import type { CpMark, CpStaffLine } from '../engine/counterpoint';

/** Spelled notes for MIDI numbers, with as few naturals after accidentals as there can be. */
function spell(midis: readonly number[]): Pitch[] {
  return spellPcs(midis.map((m) => mod(m, 12))).map(
    (name, i) => spellMidiWithLetter(midis[i] ?? 60, name.letter) as Pitch,
  );
}

/** The notes of a row or series in order, all between C4 and B4. */
export function rowPitches(pcs: readonly number[]): Pitch[] {
  return spell(pcs.map((p) => 60 + p));
}

/** Where a melody sits best on the treble staff, and how wide it may be. */
const CENTRE = 69;
const WIDEST = 19;

/**
 * A row as a melody in one of its forms, or null when it would spread too far. The shape is the row's own: each note a
 * tritone or less from the one before, turning back towards the first when it's exactly a tritone.
 */
export function rowMelody(row: readonly number[], form: RowForm): Pitch[] | null {
  const shape = [0];
  row.slice(1).forEach((p, i) => {
    const at = shape[i] ?? 0;
    const up = mod(p - (row[i] ?? 0), 12);
    shape.push(at + (up < 6 || (up === 6 && at <= 0) ? up : up - 12));
  });
  if (Math.max(...shape) - Math.min(...shape) > WIDEST) return null;
  const turned = isInverted(form.kind) ? shape.map((s) => -s) : shape;
  const line = isBackwards(form.kind) ? [...turned].reverse() : turned;
  // The form's number is the pitch class of the shape's 0: the first note, or backwards the last.
  const middle = (Math.max(...line) + Math.min(...line)) / 2;
  const base = form.n + 12 * Math.round((CENTRE - middle - form.n) / 12);
  return spell(line.map((s) => base + s));
}

/**
 * Notes as one part on a staff, a quarter each. The last is held to the end of its bar, which keeps a five-note series
 * to two whole bars. `numbers` writes each pitch class underneath.
 */
export function rowNotes(pitches: readonly Pitch[]): MelodyNote[] {
  const left = 4 - ((pitches.length - 1) % 4);
  return pitches.map((pitch, i) => ({
    pitch,
    duration:
      i < pitches.length - 1 || left === 1
        ? { value: 'q', dots: 0 }
        : { value: left === 4 ? 'w' : 'h', dots: left === 3 ? 1 : 0 },
  }));
}

export function rowLine(
  name: string,
  pitches: readonly Pitch[],
  { numbers = false, marks = [] }: { numbers?: boolean; marks?: (CpMark | undefined)[] } = {},
): CpStaffLine {
  return melodyStaffLine(name, 'treble', rowNotes(pitches), marks, {
    ...(numbers ? { below: pitches.map((p) => String(pitchClass(p))) } : {}),
  });
}

export const rowMidis = (pitches: readonly Pitch[]): number[][] =>
  pitches.map((p) => [pitchToMidi(p)]);
