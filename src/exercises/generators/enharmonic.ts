/**
 * Enharmonic names (book §1.5): a note on the staff, and another name for the same key.
 * - read:  choose its other name. The wrong options are keys a half or whole step away.
 * - write: write the same key with another letter; every such spelling is right.
 */
import { z } from 'zod';
import { CLEFS, type Clef, pitchAtPosition } from '../../engine/notation';
import {
  formatPitch,
  formatPitchName,
  isEnharmonic,
  midiToPitchCandidates,
  mod,
  type Pitch,
  pitchClass,
  pitchToMidi,
  samePitch,
} from '../../engine/pitch';
import { pick, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { parseWith } from './shared';

export const enharmonicParamsSchema = z.strictObject({
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  /**
   * `black`: the black keys' sharp and flat names. `white`: also white keys named with a sharp or flat (E♯, C♭).
   * `double`: also double sharps and flats.
   */
  names: z.enum(['black', 'white', 'double']).default('black'),
});

export type EnharmonicParams = z.infer<typeof enharmonicParamsSchema>;

export interface EnharmonicData {
  pitch: Pitch;
  clef: Clef;
  /** The name to choose (read), or one right answer (write). */
  other: Pitch;
}

const BLACK = new Set([1, 3, 6, 8, 10]);

/** The key's other names, simplest first. */
function otherNames(p: Pitch, names: EnharmonicParams['names']): Pitch[] {
  const most = names === 'double' ? 2 : 1;
  return midiToPitchCandidates(pitchToMidi(p)).filter(
    (q) => !samePitch(p, q) && Math.abs(q.accidental) <= most,
  );
}

/** Whether a shown note and its other name belong to this level (the harder ones include the easier). */
function fits(p: Pitch, names: EnharmonicParams['names']): boolean {
  const black = BLACK.has(pitchClass(p));
  if (names === 'black') return black && Math.abs(p.accidental) === 1;
  if (names === 'white') return Math.abs(p.accidental) <= 1;
  return true;
}

function generate(rng: Rng, params: EnharmonicParams, mode: Mode): Question<EnharmonicData> {
  const clef = pick(rng, params.clefs);
  const most = params.names === 'double' ? 2 : 1;
  const notes: Pitch[] = [];
  for (let position = -4; position <= 4; position++)
    for (let accidental = -most; accidental <= most; accidental++) {
      const p = { ...pitchAtPosition(position, clef), accidental };
      if (fits(p, params.names) && otherNames(p, params.names).length > 0) notes.push(p);
    }
  // A white key's other name comes up about half the time on the level that adds them.
  const white = notes.filter((p) => !BLACK.has(pitchClass(p)));
  const pitch = pick(rng, params.names === 'white' && rng.next() < 0.5 ? white : notes);
  const data: EnharmonicData = { pitch, clef, other: pick(rng, otherNames(pitch, params.names)) };
  return {
    id: `${formatPitch(pitch)}-${clef}-${mode}`,
    generator: enharmonicGenerator.id,
    mode,
    prompt: {
      text:
        mode === 'write'
          ? `This is ${formatPitch(pitch)}. Write the same key with a different letter.`
          : 'Which is another name for this note?',
      staff: notation([pitch], clef),
    },
    input:
      mode === 'write'
        ? { kind: 'staff', clef, given: [], maxColumns: 1, maxNotesPerColumn: 1 }
        : { kind: 'choice', options: options(rng, data, most) },
    data,
  };
}

function notation(pitches: Pitch[], clef: Clef, mark?: 'correct' | 'expected' | 'wrong'): Notation {
  return {
    clef,
    columns: pitches.map((pitch) => ({ notes: [{ pitch, ...(mark ? { mark } : {}) }] })),
  };
}

/** The right name and three of keys nearby, none of them another name for the note shown. */
function options(rng: Rng, d: EnharmonicData, most: number) {
  const midi = pitchToMidi(d.pitch);
  const near = shuffle(
    rng,
    [-2, -1, 1, 2].flatMap((shift) =>
      midiToPitchCandidates(midi + shift).filter((q) => Math.abs(q.accidental) <= most),
    ),
  );
  // Mostly the slips people make: the same two letters with the wrong sign.
  const letters = new Set([d.pitch.letter, d.other.letter]);
  const ranked = [
    ...near.filter((q) => letters.has(q.letter)),
    ...near.filter((q) => !letters.has(q.letter)),
  ];
  const names = [...new Set(ranked.map(formatPitchName))].slice(0, 3);
  return shuffle(rng, [formatPitchName(d.other), ...names]).map((id) => ({ id, label: id }));
}

/** "F♯ is a half step above F, and G♭ a half step below G: the same key." */
function explain(p: Pitch, q: Pitch): string {
  const place = (n: Pitch) => {
    const name = formatPitchName(n);
    if (n.accidental === 0) return `${name} is a white key`;
    const far = Math.abs(n.accidental) === 2 ? 'two half steps' : 'a half step';
    return `${name} is ${far} ${n.accidental > 0 ? 'above' : 'below'} ${n.letter}`;
  };
  return `${place(p)}, and ${place(q)}: the same key.`;
}

function check(q: Question<EnharmonicData>, answer: Answer): CheckResult {
  const { pitch, other, clef } = q.data;
  const name = formatPitchName(pitch);
  const result = (correct: boolean, message: string, given?: Pitch, label?: string) => ({
    correct,
    feedback: {
      message,
      answer: notation(
        [pitch, correct && given ? given : other],
        clef,
        correct ? 'correct' : 'expected',
      ),
      ...(given && !correct ? { given: notation([given], clef, 'wrong') } : {}),
      audio: [[pitchToMidi(pitch)], [pitchToMidi(correct && given ? given : other)]],
    },
    ...(correct || !label
      ? {}
      : { confusion: { topic: 'enharmonic', expected: name, given: label } }),
  });

  if (answer.kind === 'choice') {
    const right = formatPitchName(other);
    if (answer.id === right) return result(true, `Yes. ${explain(pitch, other)}`);
    return result(
      false,
      `${name} is also ${right}, not ${answer.id}. ${explain(pitch, other)}`,
      undefined,
      answer.id,
    );
  }
  if (answer.kind !== 'staff')
    throw new Error(`Enharmonic questions don't take ${answer.kind} answers`);
  const written = answer.columns.flat();
  const w = written[0];
  if (!w || written.length > 1)
    return result(false, `Write one note that sounds the same as ${formatPitch(pitch)}.`);
  const wName = formatPitch(w);
  if (samePitch(w, pitch))
    return result(
      false,
      `That's ${wName} again. Use another letter: ${explain(pitch, other)}`,
      w,
      formatPitchName(w),
    );
  if (isEnharmonic(w, pitch)) return result(true, `Yes. ${explain(pitch, w)}`, w);
  if (mod(pitchToMidi(w) - pitchToMidi(pitch), 12) === 0)
    return result(
      false,
      `Right name, wrong octave: ${wName} is an octave away from ${formatPitch(pitch)}. Write ${formatPitch(other)}.`,
      w,
      formatPitchName(w),
    );
  const diff = pitchToMidi(w) - pitchToMidi(pitch);
  return result(
    false,
    `${wName} is ${String(Math.abs(diff))} half step${Math.abs(diff) === 1 ? '' : 's'} ${diff > 0 ? 'higher' : 'lower'} than ${formatPitch(pitch)}. ${explain(pitch, other)}`,
    w,
    formatPitchName(w),
  );
}

function solve(q: Question<EnharmonicData>): Answer {
  return q.input.kind === 'staff'
    ? { kind: 'staff', columns: [[q.data.other]] }
    : { kind: 'choice', id: formatPitchName(q.data.other) };
}

export const enharmonicGenerator: Generator<EnharmonicParams, EnharmonicData> = {
  id: 'enharmonic',
  modes: ['read', 'write'],
  parse: (params) => parseWith(enharmonicParamsSchema, params),
  generate,
  check,
  solve,
};
