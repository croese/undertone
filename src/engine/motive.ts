/**
 * Motives and how they're altered (book ch. 11, M8a; DECISIONS "M8a decisions"). A motive is a short melody
 * (`MelodyNote`s); each alteration here keeps it recognisable but changes one thing:
 *
 * - **inversion**: upside down around its first note. Tonal (the book's default, §11.2.1) mirrors scale steps,
 *   so a major 3rd up may come back as a minor 3rd down; real mirrors exact intervals.
 * - **retrograde**: backwards, rhythm and all (§11.2.7).
 * - **augmentation** and **diminution**: every value doubled or halved (§11.2.3).
 * - **intervallic change**: one note moved, so some intervals change; the rhythm stays (§11.2.2).
 * - **rhythmic change**: some values changed, the pitches kept (§11.2.4).
 * - **ornamentation**: a note split, with a passing or neighbor tone put in (§11.2.5).
 * - **extension**: notes added at the end (§11.2.6).
 *
 * A motive moved along the scale (a sequence) isn't altered: the book doesn't count transposition (§11.2). So
 * every comparison here is "up to transposition": the same rhythm and the same steps between notes.
 */
import { intervalBetween, transpose } from './interval';
import { diatonicNotes, type KeyContext } from './key';
import { type MelodyNote, shiftSteps } from './melody';
import { type Pitch, pitchToMidi, staffStep } from './pitch';
import type { Duration, NoteValue } from './rhythm';

export const ALTERATIONS = [
  'transposed',
  'inversion',
  'retrograde',
  'augmentation',
  'diminution',
  'intervallic',
  'rhythmic',
  'ornamentation',
  'extension',
] as const;
export type Alteration = (typeof ALTERATIONS)[number];

export const ALTERATION_NAMES: Record<Alteration, string> = {
  transposed: 'Only transposed',
  inversion: 'Inversion',
  retrograde: 'Retrograde',
  augmentation: 'Augmentation',
  diminution: 'Diminution',
  intervallic: 'Intervallic change',
  rhythmic: 'Rhythmic change',
  ornamentation: 'Ornamentation',
  extension: 'Extension',
};

/** The alterations with one right answer, which can be written: given the first note, there's one way. */
export const EXACT_ALTERATIONS = ['inversion', 'retrograde', 'augmentation', 'diminution'] as const;
export type ExactAlteration = (typeof EXACT_ALTERATIONS)[number];

const VALUES: readonly NoteValue[] = ['w', 'h', 'q', '8', '16', '32'];

const firstPitch = (notes: readonly MelodyNote[]) => notes.find((n) => n.pitch)?.pitch ?? null;

/** Move every note by scale steps in `key` (a sequence): `steps` 1 is up a 2nd, −2 down a 3rd. */
export function transposeSteps(
  notes: readonly MelodyNote[],
  key: KeyContext,
  steps: number,
): MelodyNote[] {
  const scale = diatonicNotes(key);
  return notes.map((n) => (n.pitch ? { ...n, pitch: shiftSteps(n.pitch, steps, scale) } : n));
}

/** Upside down around the first note: tonal (scale steps in `key`) or real (exact intervals). */
export function invert(notes: readonly MelodyNote[], key: KeyContext, real = false): MelodyNote[] {
  const axis = firstPitch(notes);
  if (!axis) return [...notes];
  const scale = diatonicNotes(key);
  return notes.map((n) => {
    if (!n.pitch) return n;
    if (real) {
      if (pitchToMidi(n.pitch) === pitchToMidi(axis) && staffStep(n.pitch) === staffStep(axis))
        return { ...n, pitch: axis };
      const up = pitchToMidi(n.pitch) > pitchToMidi(axis) || staffStep(n.pitch) > staffStep(axis);
      const interval = up ? intervalBetween(axis, n.pitch) : intervalBetween(n.pitch, axis);
      return { ...n, pitch: transpose(axis, interval, up ? 'down' : 'up') };
    }
    const steps = staffStep(n.pitch) - staffStep(axis);
    // The axis note keeps its own spelling; the others take the key's.
    return { ...n, pitch: steps === 0 ? n.pitch : shiftSteps(axis, -steps, scale) };
  });
}

/** Backwards: the last note first, each keeping its own value. Ties are moved to stay between the same notes. */
export function retrograde(notes: readonly MelodyNote[]): MelodyNote[] {
  const reversed = [...notes].reverse();
  return reversed.map((n, j) => {
    const rest: MelodyNote = { pitch: n.pitch, duration: n.duration };
    const tiedToNext = notes[notes.length - 2 - j]?.tie === true;
    return tiedToNext ? { ...rest, tie: true } : rest;
  });
}

function scaleValue(d: Duration, by: 1 | -1): Duration {
  const i = VALUES.indexOf(d.value) - by;
  const value = VALUES[i];
  if (i < 0 || !value) throw new Error(`Can't ${by > 0 ? 'double' : 'halve'} a ${d.value}`);
  return { ...d, value };
}

/** Every value doubled. */
export function augment(notes: readonly MelodyNote[]): MelodyNote[] {
  return notes.map((n) => ({ ...n, duration: scaleValue(n.duration, 1) }));
}

/** Every value halved. */
export function diminish(notes: readonly MelodyNote[]): MelodyNote[] {
  return notes.map((n) => ({ ...n, duration: scaleValue(n.duration, -1) }));
}

/** One of the alterations that has a single answer. */
export function alter(
  notes: readonly MelodyNote[],
  key: KeyContext,
  how: ExactAlteration,
): MelodyNote[] {
  switch (how) {
    case 'inversion':
      return invert(notes, key);
    case 'retrograde':
      return retrograde(notes);
    case 'augmentation':
      return augment(notes);
    case 'diminution':
      return diminish(notes);
  }
}

/** Move note `index` by `steps` along the scale: an intervallic change. */
export function changeInterval(
  notes: readonly MelodyNote[],
  key: KeyContext,
  index: number,
  steps: number,
): MelodyNote[] {
  const scale = diatonicNotes(key);
  return notes.map((n, i) =>
    i === index && n.pitch ? { ...n, pitch: shiftSteps(n.pitch, steps, scale) } : n,
  );
}

/**
 * Change the rhythm of notes `index` and `index + 1` without changing their total: equal values become dotted
 * and short (q q → q. 8), dotted and short become equal. Null if the pair can't be changed.
 */
export function changeRhythm(notes: readonly MelodyNote[], index: number): MelodyNote[] | null {
  const a = notes[index];
  const b = notes[index + 1];
  if (!a || !b || !a.pitch || !b.pitch || a.tie) return null;
  const v = VALUES.indexOf(a.duration.value);
  let da: Duration;
  let db: Duration;
  if (a.duration.value === b.duration.value && a.duration.dots === 0 && b.duration.dots === 0) {
    const shorter = VALUES[v + 1];
    if (!shorter) return null;
    da = { value: a.duration.value, dots: 1 };
    db = { value: shorter, dots: 0 };
  } else if (
    a.duration.dots === 1 &&
    b.duration.dots === 0 &&
    VALUES.indexOf(b.duration.value) === v + 1
  ) {
    da = { value: a.duration.value, dots: 0 };
    db = { value: a.duration.value, dots: 0 };
  } else return null;
  return notes.map((n, i) =>
    i === index ? { ...n, duration: da } : i === index + 1 ? { ...n, duration: db } : n,
  );
}

/**
 * Split note `index` into two of half its value, the second a step toward the next note (a passing tone) or,
 * if the next note is the same or a step away, a step away and back (a neighbor). Null if it can't be split.
 */
export function ornament(
  notes: readonly MelodyNote[],
  key: KeyContext,
  index: number,
): MelodyNote[] | null {
  const a = notes[index];
  const b = notes[index + 1];
  if (!a?.pitch || !b?.pitch || a.tie || a.duration.dots !== 0) return null;
  const half = VALUES[VALUES.indexOf(a.duration.value) + 1];
  if (!half || half === '32') return null;
  const gap = staffStep(b.pitch) - staffStep(a.pitch);
  const scale = diatonicNotes(key);
  let added: Pitch;
  if (Math.abs(gap) === 2) added = shiftSteps(a.pitch, Math.sign(gap), scale);
  else if (Math.abs(gap) <= 1) added = shiftSteps(a.pitch, gap > 0 ? -1 : 1, scale);
  else return null;
  const d: Duration = { value: half, dots: 0 };
  return [
    ...notes.slice(0, index),
    { pitch: a.pitch, duration: d },
    { pitch: added, duration: d },
    ...notes.slice(index + 1),
  ];
}

/** Add notes at the end, carrying on by step in the direction the motive ended, with the last value. */
export function extend(notes: readonly MelodyNote[], key: KeyContext, count: number): MelodyNote[] {
  const sounding = notes.filter((n) => n.pitch);
  const last = sounding.at(-1);
  const before = sounding.at(-2);
  if (!last?.pitch) return [...notes];
  const dir = before?.pitch && staffStep(before.pitch) > staffStep(last.pitch) ? -1 : 1;
  const scale = diatonicNotes(key);
  const added = Array.from({ length: count }, (_, i) => ({
    pitch: shiftSteps(last.pitch as Pitch, dir * (i + 1), scale),
    duration: last.duration,
  }));
  return [...notes, ...added];
}

/** The steps between consecutive sounding notes, and where the rests are. */
function shape(notes: readonly MelodyNote[]) {
  const steps: number[] = [];
  let prev: Pitch | null = null;
  for (const n of notes) {
    if (n.pitch && prev) steps.push(staffStep(n.pitch) - staffStep(prev));
    if (n.pitch) prev = n.pitch;
  }
  return {
    steps,
    rhythm: notes.map(
      (n) =>
        `${n.pitch ? '' : 'r'}${n.duration.value}${'.'.repeat(n.duration.dots)}${n.tie ? '~' : ''}`,
    ),
  };
}

/** The same rhythm and the same scale steps between notes: one is the other moved along the scale. */
export function sameUpToTransposition(a: readonly MelodyNote[], b: readonly MelodyNote[]): boolean {
  const x = shape(a);
  const y = shape(b);
  return (
    x.rhythm.length === y.rhythm.length &&
    x.rhythm.every((r, i) => r === y.rhythm[i]) &&
    x.steps.length === y.steps.length &&
    x.steps.every((s, i) => s === y.steps[i])
  );
}

/**
 * Which of transposition and the exact alterations turn `original` into `variant` (moved anywhere along the
 * scale). Empty for the inexact ones (intervallic or rhythmic change, ornamentation, extension).
 */
export function exactReadings(
  original: readonly MelodyNote[],
  variant: readonly MelodyNote[],
  key: KeyContext,
): ('transposed' | ExactAlteration)[] {
  const out: ('transposed' | ExactAlteration)[] = [];
  if (sameUpToTransposition(original, variant)) out.push('transposed');
  for (const how of EXACT_ALTERATIONS) {
    try {
      if (sameUpToTransposition(alter(original, key, how), variant)) out.push(how);
    } catch {
      // A value that can't be doubled or halved: not this alteration.
    }
  }
  return out;
}
