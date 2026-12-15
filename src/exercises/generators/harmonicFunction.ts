/**
 * Harmonic function (book §9.4, M6a): what a chord does in its key: tonic, tonic prolongation,
 * pre-dominant or dominant.
 * - read: a chord on the staff, with the key signature → its function.
 * - hear: a cadence sets up the key, then a chord plays → its function (PLAN §7: functional hearing).
 * The subtonic VII of minor is never asked: the flowchart doesn't place it (§9.6).
 */
import { z } from 'zod';
import type { ChordId } from '../../engine/chord';
import { formatKey, type KeyContext, keyId } from '../../engine/key';
import { CLEFS, type Clef } from '../../engine/notation';
import { type Pitch, pitchToMidi } from '../../engine/pitch';
import { FUNCTION_NAMES, type HarmonicFunction, harmonicFunction } from '../../engine/progression';
import { diatonicChord, type RomanAnalysis, romanNumeral } from '../../engine/roman';
import { pick, randomInt, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { keyCadence, placeChord, randomKey, romanLabel, voiceOne } from './harmony';
import { parseWith } from './shared';

const FUNCTIONS = ['tonic', 'tonicProlongation', 'predominant', 'dominant'] as const;

export const functionParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(4),
  degrees: z.array(z.number().int().min(1).max(7)).min(2).default([1, 2, 3, 4, 5, 6, 7]),
  sevenths: z.enum(['none', 'mixed']).default('none'),
  maxInversion: z.number().int().min(0).max(2).default(0),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type FunctionParams = z.infer<typeof functionParamsSchema>;

export interface FunctionData {
  key: KeyContext;
  chord: ChordId;
  analysis: RomanAnalysis;
  fn: HarmonicFunction;
  clef: Clef;
  voicing: Pitch[];
}

/** Why each chord has its function (book §9.4), by degree. */
const WHY: Record<number, string> = {
  1: 'it is the home chord: progressions start and end on it',
  2: 'it leads to the dominant; its root is a 5th above V’s',
  3: 'it shares two notes with the tonic and stretches it out, usually moving on to vi',
  4: 'it leads away from the tonic to the dominant',
  5: 'it has the leading tone and pulls back to the tonic',
  6: 'it shares two notes with the tonic and stretches it out before the pre-dominant',
  7: 'it has the leading tone and works like V without its root',
};

function generate(rng: Rng, params: FunctionParams, mode: Mode): Question<FunctionData> {
  let key: KeyContext;
  let degree: number;
  let chord: ChordId;
  let analysis: RomanAnalysis | null;
  let fn: HarmonicFunction | null;
  // The subtonic VII in minor has no function in the flowchart: draw again.
  do {
    key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
    degree = pick(rng, params.degrees);
    const seventh = params.sevenths === 'mixed' && rng.next() < 0.5;
    const inversion = mode === 'hear' ? 0 : randomInt(rng, params.maxInversion + 1);
    chord = diatonicChord(key, degree, seventh, inversion);
    analysis = romanNumeral(chord, key);
    fn = analysis && harmonicFunction(analysis);
    // A tonic six-four alone is ambiguous (cadential or not): keep to clear cases.
  } while (!analysis || !fn || (degree === 1 && chord.inversion === 2));
  const clef = pick(rng, params.clefs);
  const voicing = mode === 'hear' ? voiceOne(chord) : placeChord(chord, clef);
  const data: FunctionData = { key, chord, analysis, fn, clef, voicing };
  return {
    id: `${keyId(key)}-${analysis.text}-${clef}-${mode}`,
    generator: functionGenerator.id,
    mode,
    prompt:
      mode === 'hear'
        ? {
            text: 'The cadence sets up the key. What does the chord after it do?',
            context: keyCadence(key),
            audio: [voicing.map(pitchToMidi)],
          }
        : {
            text: `In ${formatKey(key)}, what is this chord's function?`,
            staff: shown(data),
          },
    input: {
      kind: 'choice',
      options: FUNCTIONS.map((f) => ({ id: f, label: capitalised(FUNCTION_NAMES[f]) })),
    },
    data,
  };
}

const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function shown(d: FunctionData, mark?: 'correct' | 'expected'): Notation {
  return {
    clef: d.clef,
    keySignature: d.key,
    columns: [{ notes: d.voicing.map((pitch) => ({ pitch, mark })) }],
  };
}

function check(q: Question<FunctionData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Function questions don't take ${answer.kind}`);
  const d = q.data;
  const label = romanLabel(d.analysis);
  const name = FUNCTION_NAMES[d.fn];
  const why = `${label} is ${d.fn === 'tonicProlongation' ? '' : 'a '}${name} chord: ${WHY[d.analysis.degree] ?? ''}.`;
  const correct = answer.id === d.fn;
  const given = (FUNCTIONS as readonly string[]).includes(answer.id)
    ? FUNCTION_NAMES[answer.id as HarmonicFunction]
    : answer.id;
  return {
    correct,
    feedback: {
      message: correct ? `Yes. ${why}` : `It's ${name}, not ${given}. ${why}`,
      answer: shown(d, correct ? 'correct' : 'expected'),
      audio: [d.voicing.map(pitchToMidi)],
      ...(q.mode === 'hear' ? { context: keyCadence(d.key) } : {}),
    },
    ...(correct ? {} : { confusion: { topic: 'function', expected: name, given } }),
  };
}

export const functionGenerator: Generator<FunctionParams, FunctionData> = {
  id: 'function',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(functionParamsSchema, params),
  generate,
  check,
  solve: (q) => ({ kind: 'choice', id: q.data.fn }),
};
