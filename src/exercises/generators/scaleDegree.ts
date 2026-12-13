/**
 * Scale degrees (book ch. 3.4) and hearing them in a key (PLAN §7: functional hearing is the core).
 * - read:  a note on the staff, with the key signature → its scale-degree name (or number).
 * - hear:  a cadence sets up a new key, then one note plays → which degree (1̂–7̂).
 * - play:  a cadence sets up the key → play the degree asked for (any octave).
 * In minor, read mode shows 7̂ raised (leading tone) or not (subtonic); by ear the cadence uses the
 * raised 7̂, so hear and play use the leading tone too.
 */
import { z } from 'zod';
import { degreeNote, formatKey, type KeyContext, keyId } from '../../engine/key';
import { CLEFS, type Clef, staffPosition } from '../../engine/notation';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  pitchClass,
  pitchToMidi,
} from '../../engine/pitch';
import { degreeName } from '../../engine/scale';
import { pick, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { confusedPair } from '../framework/types';
import { keyCadence, randomKey, tonicOctave } from './harmony';
import { parseWith, spellLike } from './shared';

export const scaleDegreeParamsSchema = z.strictObject({
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(4),
  degrees: z.array(z.number().int().min(1).max(7)).min(2).default([1, 2, 3, 4, 5, 6, 7]),
  /** Read mode: answer with the degree's name (tonic, supertonic…) or its number (1̂–7̂). */
  ask: z.enum(['name', 'number']).default('name'),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type ScaleDegreeParams = z.infer<typeof scaleDegreeParamsSchema>;

export interface ScaleDegreeData {
  key: KeyContext;
  degree: number;
  /** Minor only: 7̂ raised (leading tone). */
  raised: boolean;
  pitch: Pitch;
  clef: Clef;
  ask: ScaleDegreeParams['ask'];
  /** Choice ids: degree numbers, plus "7s" for the subtonic in minor (read by name). */
  choices: string[];
}

const caret = (n: number | string) => `${String(n)}̂`;

function nameOf(degree: number, raised: boolean, mode: KeyContext['mode']): string {
  return degreeName(degree, mode === 'minor' && degree === 7 && !raised);
}

/** The degree a logged label names: "5̂ (dominant)" or "the dominant" → 5 (for `focus`). */
function degreeOfLabel(label: string, mode: KeyContext['mode']): number | undefined {
  const digit = /^(\d)\u0302/.exec(label)?.[1];
  if (digit) return Number(digit);
  const name = /^the (.+)$/.exec(label)?.[1];
  for (let degree = 1; degree <= 7; degree++) {
    if (nameOf(degree, true, mode) === name || nameOf(degree, false, mode) === name) return degree;
  }
  return undefined;
}

/** The note in the octave from the tonic upwards (tonic around middle C), placed in the clef. */
function placeNote(k: KeyContext, degree: number, raised: boolean, clef: Clef): Pitch {
  const name = degreeNote(k, degree, raised);
  const tonic = { ...k.tonic, octave: tonicOctave(k) };
  let p: Pitch = { ...name, octave: tonic.octave };
  while (pitchToMidi(p) < pitchToMidi(tonic)) p = { ...p, octave: p.octave + 1 };
  // Move by octaves to sit on the staff of this clef.
  while (staffPosition(p, clef) > 5) p = { ...p, octave: p.octave - 1 };
  while (staffPosition(p, clef) < -5) p = { ...p, octave: p.octave + 1 };
  return p;
}

function generate(rng: Rng, params: ScaleDegreeParams, mode: Mode): Question<ScaleDegreeData> {
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const degree = pick(rng, params.degrees);
  // Read mode in minor practises both forms of 7̂; by ear the cadence's leading tone is the 7th.
  const raised = key.mode === 'minor' && degree === 7 && (mode !== 'read' || rng.next() < 0.5);
  const clef = pick(rng, params.clefs);
  const pitch =
    mode === 'read'
      ? placeNote(key, degree, raised, clef)
      : placeNote(key, degree, raised, 'treble');
  const degrees = [...params.degrees].sort((a, b) => a - b).map(String);
  const choices =
    mode === 'read' && params.ask === 'name' && key.mode === 'minor' && params.degrees.includes(7)
      ? [...degrees, '7s']
      : degrees;
  const data: ScaleDegreeData = { key, degree, raised, pitch, clef, ask: params.ask, choices };
  return {
    id: `${keyId(key)}-${String(degree)}${raised ? 'r' : ''}-${clef}-${mode}`,
    generator: scaleDegreeGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

function shown(d: ScaleDegreeData, mark?: 'correct' | 'expected'): Notation {
  return { clef: d.clef, keySignature: d.key, columns: [{ notes: [{ pitch: d.pitch, mark }] }] };
}

function promptFor(d: ScaleDegreeData, mode: Mode): Question['prompt'] {
  switch (mode) {
    case 'read':
      return {
        text: `In ${formatKey(d.key)}, which scale degree is this note?`,
        staff: shown(d),
      };
    case 'hear':
      return {
        text: 'The cadence sets up the key. Which scale degree is the note after it?',
        context: keyCadence(d.key),
        audio: [[pitchToMidi(d.pitch)]],
      };
    default:
      return {
        text: `After the cadence, play ${caret(d.degree)} (the ${nameOf(d.degree, d.raised, d.key.mode)}) of its key, in any octave.`,
        context: keyCadence(d.key),
        audio: [],
      };
  }
}

function optionFor(d: ScaleDegreeData, id: string, byName: boolean) {
  const degree = id === '7s' ? 7 : Number(id);
  const raised = id !== '7s';
  const name = nameOf(degree, raised, d.key.mode);
  return byName
    ? { id, label: name }
    : { id, label: caret(degree), longLabel: `${String(degree)}, ${name}` };
}

function inputFor(d: ScaleDegreeData, mode: Mode): Question['input'] {
  if (mode === 'play') return { kind: 'notes', count: 1 };
  const byName = mode === 'read' && d.ask === 'name';
  return { kind: 'choice', options: d.choices.map((id) => optionFor(d, id, byName)) };
}

/** "G is 5̂, the dominant, in C major: C D E F G." */
function explain(d: ScaleDegreeData): string {
  const notes = [1, 2, 3, 4, 5, 6, 7]
    .slice(0, d.degree)
    .map((n) => formatPitchName(degreeNote(d.key, n, n === 7 && d.raised)))
    .join(' ');
  const seventh =
    d.key.mode === 'minor' && d.degree === 7
      ? d.raised
        ? ' Raised a half step below the tonic, 7̂ is the leading tone.'
        : ' A whole step below the tonic, 7̂ is the subtonic.'
      : '';
  return `${formatPitchName(d.pitch)} is ${caret(d.degree)}, the ${nameOf(d.degree, d.raised, d.key.mode)}, in ${formatKey(d.key)}: ${notes}.${seventh}`;
}

function result(
  d: ScaleDegreeData,
  correct: boolean,
  message: string,
  mode: Mode,
  extra: { given?: Notation; confusion?: CheckResult['confusion'] } = {},
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: shown(d, correct ? 'correct' : 'expected'),
      ...(extra.given ? { given: extra.given } : {}),
      audio: [[pitchToMidi(d.pitch)]],
      ...(mode === 'read' ? {} : { context: keyCadence(d.key) }),
    },
    ...(correct || !extra.confusion ? {} : { confusion: extra.confusion }),
  };
}

function checkChoice(d: ScaleDegreeData, id: string, mode: Mode): CheckResult {
  const answerId = d.key.mode === 'minor' && d.degree === 7 && !d.raised ? '7s' : String(d.degree);
  const byName = mode === 'read' && d.ask === 'name';
  const show = (x: string) => {
    const degree = x === '7s' ? 7 : Number(x);
    const name = nameOf(degree, x !== '7s', d.key.mode);
    return byName ? `the ${name}` : `${caret(degree)} (${name})`;
  };
  if (id === answerId) return result(d, true, `Yes. ${explain(d)}`, mode);
  return result(d, false, `It's ${show(answerId)}, not ${show(id)}. ${explain(d)}`, mode, {
    confusion: { topic: `degree:${d.key.mode}`, expected: show(answerId), given: show(id) },
  });
}

function checkPlayed(d: ScaleDegreeData, midis: number[]): CheckResult {
  const played = [...new Set(midis)];
  const first = played[0];
  if (played.length !== 1 || first === undefined) {
    return result(d, false, `Play one note: ${caret(d.degree)}. ${explain(d)}`, 'play');
  }
  const p = spellLike(first, [d.pitch]);
  const given: Notation = {
    clef: 'treble',
    keySignature: d.key,
    columns: [
      { notes: [{ pitch: p, mark: pitchClass(p) === pitchClass(d.pitch) ? 'correct' : 'wrong' }] },
    ],
  };
  if (pitchClass(p) === pitchClass(d.pitch)) {
    return result(d, true, `Yes: ${formatPitch(p)}. ${explain(d)}`, 'play', { given });
  }
  return result(d, false, `You played ${formatPitchName(p)}. ${explain(d)}`, 'play', {
    given,
    confusion: {
      topic: `degree:${d.key.mode}`,
      expected: caret(d.degree),
      given: formatPitchName(p),
    },
  });
}

function check(q: Question<ScaleDegreeData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id, q.mode);
    case 'notes':
      return checkPlayed(q.data, answer.midis);
    default:
      throw new Error(`Scale-degree questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<ScaleDegreeData>): Answer {
  const d = q.data;
  if (q.input.kind === 'notes') return { kind: 'notes', midis: [pitchToMidi(d.pitch)] };
  const id = d.key.mode === 'minor' && d.degree === 7 && !d.raised ? '7s' : String(d.degree);
  return { kind: 'choice', id };
}

export const scaleDegreeGenerator: Generator<ScaleDegreeParams, ScaleDegreeData> = {
  id: 'scaleDegree',
  modes: ['read', 'hear', 'play'],
  parse: (params) => parseWith(scaleDegreeParamsSchema, params),
  focus: (params, c) => {
    const mode = /^degree:(major|minor)$/.exec(c.topic)?.[1] as KeyContext['mode'] | undefined;
    if (!mode) return null;
    const pair = confusedPair(degreeOfLabel(c.expected, mode), degreeOfLabel(c.given, mode));
    return pair ? { ...params, keyModes: [mode], degrees: pair } : null;
  },
  generate,
  check,
  solve,
};
