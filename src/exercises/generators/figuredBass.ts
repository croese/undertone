/**
 * Figured bass (book ch. 16, M6a).
 * - read:  a chord on the staff → its inversion figures (none, 6, 6/4; 7, 6/5, 4/3, 4/2).
 * - write: a bass note on a grand staff with figures (and their accidentals) → write the chord above it.
 *          Any octave and doubling, as long as the given bass stays the lowest note.
 * Chords are the key's diatonic triads and sevenths, and with `secondary` its secondary dominants too, so
 * the figures carry accidentals (V7/V in C: "♯" for the F♯ … book 16.5).
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { figuresFor } from '../../engine/figuredBass';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import { CLEFS, type Clef } from '../../engine/notation';
import { formatPitch, formatPitchName, type Pitch, pitchToMidi } from '../../engine/pitch';
import {
  diatonicChord,
  type RomanAnalysis,
  romanNumeral,
  secondaryChord,
  tonicizableDegrees,
} from '../../engine/roman';
import { voiceProgression } from '../../engine/voicing';
import { pick, randomInt, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { type ChordTarget, checkChord, placeChord, randomKey, romanLabel } from './harmony';
import { parseWith } from './shared';

export const figuredBassParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  sevenths: z.enum(['none', 'only', 'mixed']).default('none'),
  maxInversion: z.number().int().min(0).max(3).default(2),
  /** Also secondary dominants (V and V7 of the key's chords), whose figures need accidentals. */
  secondary: z.boolean().default(false),
  /** Read mode's staff. */
  clefs: z.array(z.enum(CLEFS)).min(1).default(['bass']),
});

export type FiguredBassParams = z.infer<typeof figuredBassParamsSchema>;

export interface FiguredBassData {
  key: KeyContext;
  chord: ChordId;
  analysis: RomanAnalysis;
  /** The full figures with accidentals ("7/♯"), as written under the bass. */
  figures: string;
  /** Read: clef; write: the grand staff. */
  clef: Clef | 'grand';
  voicing: Pitch[];
}

const TRIAD_FIGURES = ['5/3', '6', '6/4'];
const SEVENTH_FIGURES = ['7', '6/5', '4/3', '4/2'];

/** The inversion figure a read question asks for ("5/3" for root position). */
function inversionFigure(chord: ChordId): string {
  const list = chord.tones.length === 4 ? SEVENTH_FIGURES : TRIAD_FIGURES;
  return list[chord.inversion] ?? '';
}

/** Figures for a prompt or message: "6/5", or "none (5/3)". */
export function figuresText(figures: string): string {
  return figures === '' ? 'no figures (5/3)' : figures;
}

function pickChord(rng: Rng, params: FiguredBassParams, key: KeyContext, mode: Mode): ChordId {
  const seventh = params.sevenths === 'only' || (params.sevenths === 'mixed' && rng.next() < 0.5);
  const maxInv = Math.min(params.maxInversion, seventh ? 3 : 2);
  const inversion = randomInt(rng, maxInv + 1);
  if (params.secondary && mode === 'write' && rng.next() < 0.5) {
    const target = pick(rng, tonicizableDegrees(key));
    return secondaryChord(key, target, seventh ? 'V7' : 'V', inversion);
  }
  const degree = pick(rng, [1, 2, 3, 4, 5, 6, 7]);
  return diatonicChord(key, degree, seventh, inversion);
}

function generate(rng: Rng, params: FiguredBassParams, mode: Mode): Question<FiguredBassData> {
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const chord = pickChord(rng, params, key, mode);
  const analysis = romanNumeral(chord, key) as RomanAnalysis;
  const figures = figuresFor(chord, key);
  const clef: Clef | 'grand' = mode === 'write' ? 'grand' : pick(rng, params.clefs);
  const voicing =
    mode === 'write' ? (voiceProgression([chord])[0] ?? []) : placeChord(chord, clef as Clef);
  const data: FiguredBassData = { key, chord, analysis, figures, clef, voicing };
  const bass = voicing[0] as Pitch;
  const options = (chord.tones.length === 4 ? SEVENTH_FIGURES : TRIAD_FIGURES).map((f) => ({
    id: f,
    label: f === '5/3' ? '5/3 (root position)' : f,
  }));
  return {
    id: `${keyId(key)}-${analysis.text}-${clef}-${mode}`,
    generator: figuredBassGenerator.id,
    mode,
    prompt:
      mode === 'write'
        ? {
            text: `In ${formatKey(key)}, realize the figured bass: ${formatPitchName(bass)} with ${figuresText(figures)}. Write the chord above the bass.`,
            staff: { clef: 'grand', keySignature: key, columns: [{ notes: [{ pitch: bass }] }] },
          }
        : {
            text: `In ${formatKey(key)}, which figures go under this chord's bass note?`,
            staff: shown(data),
          },
    input:
      mode === 'write'
        ? {
            kind: 'staff',
            clef: 'grand',
            keySignature: key,
            given: [[bass]],
            maxColumns: 1,
            maxNotesPerColumn: 6,
          }
        : { kind: 'choice', options },
    data,
  };
}

function shown(d: FiguredBassData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    keySignature: d.key,
    columns: [{ notes: d.voicing.map((pitch) => ({ pitch, mark })) }],
  };
}

/** How the figures turn into notes: intervals above the bass, in the key (book 16.2). */
function explain(d: FiguredBassData): string {
  const bass = formatPitchName(d.chord.bass);
  const notes = d.chord.tones.map(formatPitchName).join(' ');
  const accidentals = /[♯♭♮]/.test(d.figures)
    ? ' An accidental in the figures changes that note from the key signature; one on its own changes the 3rd above the bass.'
    : '';
  return `${figuresText(d.figures)} over ${bass} means ${intervalsText(d)} above ${bass} in ${formatKey(d.key)}: ${notes}, ${romanLabel(d.analysis)}.${accidentals}`;
}

function intervalsText(d: FiguredBassData): string {
  const seventh = d.chord.tones.length === 4;
  const full = seventh
    ? ['a 3rd, 5th and 7th', 'a 3rd, 5th and 6th', 'a 3rd, 4th and 6th', 'a 2nd, 4th and 6th']
    : ['a 3rd and 5th', 'a 3rd and 6th', 'a 4th and 6th'];
  return full[d.chord.inversion] ?? '';
}

function checkRead(d: FiguredBassData, id: string): CheckResult {
  const want = inversionFigure(d.chord);
  const correct = id === want;
  const member = ['root', '3rd', '5th', '7th'][d.chord.inversion] ?? '';
  const why = `${formatPitchName(d.chord.bass)}, the ${member}, is in the bass, so the notes above it are ${intervalsText(d)}: ${want === '5/3' ? 'root position, 5/3, usually written with no figures' : want}.`;
  return {
    correct,
    feedback: {
      message: correct ? `Yes. ${why}` : `It's ${want}, not ${id}. ${why} ${explain(d)}`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: [d.voicing.map(pitchToMidi)],
    },
    ...(correct ? {} : { confusion: { topic: 'figures', expected: want, given: id } }),
  };
}

function check(q: Question<FiguredBassData>, answer: Answer): CheckResult {
  const d = q.data;
  if (answer.kind === 'choice') return checkRead(d, answer.id);
  if (answer.kind !== 'staff') throw new Error(`Figured bass questions don't take ${answer.kind}`);
  const target: ChordTarget = {
    chord: d.chord,
    voicing: d.voicing,
    clef: 'bass',
    key: d.key,
    name: `the chord for ${formatPitchName(d.chord.bass)} with ${figuresText(d.figures)}`,
    hint: explain(d),
  };
  const checked = checkChord(target, answer.columns.flat(), true);
  // The answer staff is the grand staff the question was asked on.
  const regrand = (n: Notation): Notation => ({ ...n, clef: 'grand' });
  const result: CheckResult = {
    ...checked,
    feedback: {
      ...checked.feedback,
      answer: regrand(checked.feedback.answer),
      ...(checked.feedback.given ? { given: regrand(checked.feedback.given) } : {}),
    },
  };
  const bass = d.voicing[0] as Pitch;
  const notes = [...answer.columns.flat()].sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
  if (notes[0] && pitchToMidi(notes[0]) < pitchToMidi(bass)) {
    return {
      ...result,
      correct: false,
      feedback: {
        ...result.feedback,
        message: `${formatPitch(notes[0])} is below the given bass, ${formatPitch(bass)}: the bass note stays the lowest. ${explain(d)}`,
      },
    };
  }
  return result;
}

function solve(q: Question<FiguredBassData>): Answer {
  return q.input.kind === 'staff'
    ? { kind: 'staff', columns: [q.data.voicing] }
    : { kind: 'choice', id: inversionFigure(q.data.chord) };
}

export const figuredBassGenerator: Generator<FiguredBassParams, FiguredBassData> = {
  id: 'figuredBass',
  modes: ['read', 'write'],
  parse: (params) => parseWith(figuredBassParamsSchema, params),
  generate,
  check,
  solve,
};
