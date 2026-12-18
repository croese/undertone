/**
 * Melodies with rhythm (M7d, shared since M8a): notes with durations (`MelodyNote`), written as text like
 * `r/16 C5/16 D5/8. E5/q~ E5/8`, and what every melody needs: its length, steps along the scale, its own staff
 * (`melodyStaffLine`) and its sound on the audio clock (`melodySound`). Fugues (`fugue.ts`), non-chord tones
 * (`nct.ts`) and motives (`motive.ts`) build on it.
 */
import type { CpMark, CpStaffLine } from './counterpoint';
import { intervalBetween, transpose } from './interval';
import type { KeyContext } from './key';
import {
  formatPitch,
  letterAt,
  parsePitch,
  type Pitch,
  type PitchName,
  pitchToMidi,
  staffStep,
} from './pitch';
import type { Clef } from './notation';
import { type Duration, durationTicks, type NoteValue, WHOLE } from './rhythm';
import type { TimedNote } from './rhythmPlayback';

// ── Melodies ──────────────────────────────────────────────────────────────────────────────────────

/** A note (or, with no pitch, a rest) with its duration; `tie` holds it into the next note. */
export interface MelodyNote {
  pitch: Pitch | null;
  duration: Duration;
  tie?: boolean;
}

/** `C5/8`, `F♯4/q.`, `r/16`, `E5/h~` (tied to the next note), separated by spaces. */
export function parseMelody(text: string): MelodyNote[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const m = /^(.+)\/(w|h|q|8|16|32)(\.{0,2})(~?)$/.exec(token);
      if (!m) throw new Error(`Not a melody note: "${token}" in "${text}"`);
      const pitch = m[1] === 'r' ? null : parsePitch(m[1] as string);
      const note: MelodyNote = {
        pitch,
        duration: { value: m[2] as NoteValue, dots: (m[3] ?? '').length as 0 | 1 | 2 },
      };
      if (m[4]) note.tie = true;
      return note;
    });
}

export function formatMelody(notes: readonly MelodyNote[]): string {
  return notes
    .map(
      (n) =>
        `${n.pitch ? formatPitch(n.pitch) : 'r'}/${n.duration.value}${'.'.repeat(n.duration.dots)}${n.tie ? '~' : ''}`,
    )
    .join(' ');
}

/** Length in ticks (a whole note is `WHOLE`). */
export function melodyTicks(notes: readonly MelodyNote[]): number {
  return notes.reduce((sum, n) => sum + durationTicks(n.duration), 0);
}

/** A diatonic step: the next letter, one or two semitones away. */
export function isStep(a: Pitch, b: Pitch): boolean {
  const semis = Math.abs(pitchToMidi(b) - pitchToMidi(a));
  return Math.abs(staffStep(b) - staffStep(a)) === 1 && semis >= 1 && semis <= 2;
}

/** Move a note by scale steps, taking each letter's accidental from `scale` (the 7 notes, any order). */
export function shiftSteps(p: Pitch, steps: number, scale: readonly PitchName[]): Pitch {
  // Octaves are exact: a raised note keeps its accidental an octave lower.
  if (steps % 7 === 0) return { ...p, octave: p.octave + steps / 7 };
  const step = staffStep(p) + steps;
  const letter = letterAt(step);
  const accidental = scale.find((n) => n.letter === letter)?.accidental ?? 0;
  return { letter, accidental, octave: Math.floor(step / 7) };
}

/**
 * The melody moved by exact interval so `from`'s tonic lands on `to`'s, in the octave nearest its own: every
 * note keeps its scale degree. Rests stay rests.
 */
export function moveToKey(
  notes: readonly MelodyNote[],
  from: KeyContext,
  to: KeyContext,
): MelodyNote[] {
  const a: Pitch = { ...from.tonic, octave: 4 };
  const b = [3, 4, 5]
    .map((octave): Pitch => ({ ...to.tonic, octave }))
    .reduce((best, p) =>
      Math.abs(pitchToMidi(p) - pitchToMidi(a)) < Math.abs(pitchToMidi(best) - pitchToMidi(a))
        ? p
        : best,
    );
  const up = pitchToMidi(b) >= pitchToMidi(a);
  const shift = up ? intervalBetween(a, b) : intervalBetween(b, a);
  return notes.map((n) =>
    n.pitch ? { ...n, pitch: transpose(n.pitch, shift, up ? 'up' : 'down') } : n,
  );
}

// ── Staff and sound ───────────────────────────────────────────────────────────────────────────────

/**
 * A melody as one part on its own staff, with marks by note index (e.g. a tonal answer's changed notes) and,
 * optionally, text over and under notes (M8a: NCT labels, Roman numerals).
 */
export function melodyStaffLine(
  name: string,
  clef: Clef,
  notes: readonly MelodyNote[],
  marks: readonly (CpMark | undefined)[] = [],
  labels: {
    above?: readonly (string | undefined)[];
    below?: readonly (string | undefined)[];
  } = {},
): CpStaffLine {
  return {
    clef,
    name,
    notes: notes.map((n, i) => {
      const { value, dots } = n.duration;
      if (value === '32' || dots > 1 || n.duration.tuplet)
        throw new Error(`A part's staff can't draw ${formatMelody([n])}`);
      const mark = marks[i];
      const above = labels.above?.[i];
      const below = labels.below?.[i];
      return {
        ...(above ? { above } : {}),
        ...(below ? { below } : {}),
        pitch: n.pitch,
        duration: value,
        ...(dots === 1 ? { dots: 1 as const } : {}),
        ...(n.pitch ? {} : { rest: true }),
        ...(n.tie ? { tie: true } : {}),
        ...(mark ? { mark } : {}),
      };
    }),
  };
}

/** The clef a melody reads best in: treble from middle C up (on average), else bass. */
export function melodyClef(notes: readonly MelodyNote[]): Clef {
  const ps = notes.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []));
  const mean = ps.reduce((a, b) => a + b, 0) / Math.max(1, ps.length);
  return mean >= 60 ? 'treble' : 'bass';
}

/**
 * A melody on the audio clock: each note from `start` seconds, a quarter note lasting `quarterSeconds`; a tied
 * note is held through the note it's tied to.
 */
export function melodySound(
  notes: readonly MelodyNote[],
  quarterSeconds: number,
  start = 0,
): TimedNote[] {
  const out: TimedNote[] = [];
  let at = start;
  let held: TimedNote | null = null;
  for (const n of notes) {
    const length = (durationTicks(n.duration) / (WHOLE / 4)) * quarterSeconds;
    if (held && n.pitch) held.length += length;
    else if (n.pitch) {
      const note = { midis: [pitchToMidi(n.pitch)], start: at, length };
      out.push(note);
      held = n.tie ? note : null;
    }
    if (!n.tie) held = null;
    at += length;
  }
  return out;
}
