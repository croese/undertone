/**
 * Relative and parallel keys (book §3.2):
 * - read:  "What is the relative minor of E♭ major?" → which key (buttons). The other relation's answer is always one of
 *          the choices, as mixing the two up is the usual mistake.
 * - write: "Write the key signature of the parallel minor of D major" → find the key, then place its sharps or flats.
 *          Checked like the key signature drill.
 */
import { z } from 'zod';
import {
  allKeys,
  degreeNote,
  formatKey,
  type KeyContext,
  keyId,
  keySignature,
  parallelKey,
  parseKeyId,
  relativeKey,
  sameKey,
  signatureCount,
} from '../../engine/key';
import { CLEFS, type Clef, keySignatureLayout } from '../../engine/notation';
import { formatPitchName, pitchClass } from '../../engine/pitch';
import { pick, type Rng, shuffle } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  PlacedAccidental,
  Question,
} from '../framework/types';
import { judgeSignature } from './keySignature';
import { parseWith } from './shared';

const RELATIONS = ['relative', 'parallel'] as const;
type Relation = (typeof RELATIONS)[number];

export const keyRelationParamsSchema = z.strictObject({
  relations: z
    .array(z.enum(RELATIONS))
    .min(1)
    .default([...RELATIONS]),
  /** The mode of the key the question gives; the answer is in the other mode. */
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major', 'minor']),
  /** Largest signature of either key, e.g. 3 = up to three sharps or flats. */
  maxAccidentals: z.number().int().min(3).max(7).default(4),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type KeyRelationParams = z.infer<typeof keyRelationParamsSchema>;

export interface KeyRelationData {
  relation: Relation;
  from: KeyContext;
  /** The answer. */
  to: KeyContext;
  clef: Clef;
  /** Keys offered as answers (read mode). */
  choices: KeyContext[];
}

const CHOICE_COUNT = 4;

function related(k: KeyContext, relation: Relation): KeyContext {
  return relation === 'relative' ? relativeKey(k) : parallelKey(k);
}

/** "the relative minor of E♭ major" */
function phrase(d: Pick<KeyRelationData, 'relation' | 'from' | 'to'>): string {
  return `the ${d.relation} ${d.to.mode} of ${formatKey(d.from)}`;
}

/**
 * The answer and three keys of the same mode: the other relation's, the answer's enharmonic twin (B♭ minor and A♯ minor,
 * where both exist), then the nearest signatures.
 */
function choicesFor(from: KeyContext, to: KeyContext, relation: Relation): KeyContext[] {
  const all = allKeys(to.mode);
  const other = related(from, relation === 'relative' ? 'parallel' : 'relative');
  const rank = (k: KeyContext) => {
    if (sameKey(k, to)) return -3;
    if (sameKey(k, other)) return -2;
    if (pitchClass(k.tonic) === pitchClass(to.tonic)) return -1;
    return Math.abs(signatureCount(k) - signatureCount(to));
  };
  return all.sort((a, b) => rank(a) - rank(b)).slice(0, CHOICE_COUNT);
}

function generate(rng: Rng, params: KeyRelationParams, mode: Mode): Question<KeyRelationData> {
  const relation = pick(rng, params.relations);
  const inRange = (k: KeyContext) => Math.abs(signatureCount(k)) <= params.maxAccidentals;
  // D♭ major has no parallel minor to ask for: its signature would need eight flats.
  const keys = allKeys(pick(rng, params.keyModes)).filter(
    (k) => inRange(k) && inRange(related(k, relation)),
  );
  const from = pick(rng, keys);
  const to = related(from, relation);
  const clef = pick(rng, params.clefs);
  const choices = shuffle(rng, choicesFor(from, to, relation));
  const data: KeyRelationData = { relation, from, to, clef, choices };
  const write = mode === 'write';
  return {
    id: `${relation}-${keyId(from)}-${mode}${write ? `-${clef}` : ''}`,
    generator: keyRelationGenerator.id,
    mode,
    prompt: {
      text: write
        ? `Write the key signature of ${phrase(data)} (${clef} clef).`
        : `What is ${phrase(data)}?`,
    },
    input: write
      ? { kind: 'keySignature', clef, maxAccidentals: 7 }
      : { kind: 'choice', options: choices.map((k) => ({ id: keyId(k), label: formatKey(k) })) },
    data,
  };
}

/** "3 flats", "1 sharp", "no sharps or flats" */
function countText(k: KeyContext): string {
  const n = signatureCount(k);
  if (n === 0) return 'no sharps or flats';
  return `${Math.abs(n)} ${n > 0 ? 'sharp' : 'flat'}${Math.abs(n) === 1 ? '' : 's'}`;
}

/** How to get from one key to the other. */
function explain(d: KeyRelationData): string {
  if (d.relation === 'parallel') {
    return `Parallel keys share a tonic, and the minor key has three more flats or three fewer sharps: ${formatKey(d.from)} has ${countText(d.from)}, ${formatKey(d.to)} ${countText(d.to)}.`;
  }
  const major = d.from.mode === 'major' ? d.from : d.to;
  const path = [1, 7, 6].map((degree) => formatPitchName(degreeNote(major, degree)));
  return d.to.mode === 'minor'
    ? `Relative keys share a signature: go down three half steps and three letters from the major tonic, ${path.join('–')}.`
    : `Relative keys share a signature: go up three half steps and three letters from the minor tonic, ${path.reverse().join('–')}.`;
}

function result(
  d: KeyRelationData,
  correct: boolean,
  message: string,
  given?: string,
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: { clef: d.clef, keySignature: d.to, columns: [] },
      audio: [],
    },
    ...(correct || given === undefined
      ? {}
      : { confusion: { topic: 'keyRelation', expected: formatKey(d.to), given } }),
  };
}

function checkChoice(d: KeyRelationData, id: string): CheckResult {
  if (id === keyId(d.to)) return result(d, true, `Yes: ${formatKey(d.to)}. ${explain(d)}`);
  const guess = parseKeyId(id);
  const name = formatKey(guess);
  let why = '';
  if (sameKey(guess, related(d.from, d.relation === 'relative' ? 'parallel' : 'relative'))) {
    why =
      d.relation === 'relative'
        ? ` ${name} is the parallel ${guess.mode}: same tonic, different signature.`
        : ` ${name} is the relative ${guess.mode}: same signature, different tonic.`;
  } else if (pitchClass(guess.tonic) === pitchClass(d.to.tonic)) {
    why = ` ${name} sounds the same, but it's written with ${countText(guess)}.`;
  }
  return result(d, false, `It's ${formatKey(d.to)}, not ${name}.${why} ${explain(d)}`, name);
}

function checkWritten(d: KeyRelationData, given: readonly PlacedAccidental[]): CheckResult {
  const { correct, message, summary } = judgeSignature(d.to, d.clef, given);
  const is = `${formatKey(d.to)} is ${phrase(d)}.`;
  if (correct) {
    const names = keySignature(d.to).accidentals.map(formatPitchName).join(' ');
    return result(d, true, `Yes: ${names || 'an empty signature'}. ${is} ${explain(d)}`);
  }
  // The other key's signature, written without a slip: the relation is the problem, not the signature.
  if (d.relation === 'parallel' && judgeSignature(d.from, d.clef, given).correct) {
    return result(
      d,
      false,
      `That's the signature of ${formatKey(d.from)} itself, which its relative ${d.to.mode} shares. ${is} ${explain(d)}`,
      formatKey(relativeKey(d.from)),
    );
  }
  const parallel = parallelKey(d.from);
  if (
    d.relation === 'relative' &&
    Math.abs(signatureCount(parallel)) <= 7 &&
    judgeSignature(parallel, d.clef, given).correct
  ) {
    return result(
      d,
      false,
      `That's the signature of ${formatKey(parallel)}, the parallel ${parallel.mode}. ${is} ${explain(d)}`,
      formatKey(parallel),
    );
  }
  return result(d, false, `${is} ${message} ${explain(d)}`, summary);
}

function check(q: Question<KeyRelationData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id);
    case 'keySignature':
      return checkWritten(q.data, answer.accidentals);
    default:
      throw new Error(`Relative and parallel key questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<KeyRelationData>): Answer {
  const { to, clef } = q.data;
  if (q.input.kind !== 'keySignature') return { kind: 'choice', id: keyId(to) };
  return {
    kind: 'keySignature',
    accidentals: keySignatureLayout(to, clef).map(({ position, accidental }) => ({
      position,
      accidental,
    })),
  };
}

export const keyRelationGenerator: Generator<KeyRelationParams, KeyRelationData> = {
  id: 'keyRelation',
  modes: ['read', 'write'],
  parse: (params) => parseWith(keyRelationParamsSchema, params),
  generate,
  check,
  solve,
};
