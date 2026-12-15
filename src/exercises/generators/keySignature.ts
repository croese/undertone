/**
 * Key signatures (book ch. 2.6 major, ch. 3.3 minor):
 * - read:  a signature on the staff → which key (buttons).
 * - write: "Write the key signature of A major" → place the sharps or flats on the staff
 *          (KeySignatureEntry). Checked for the accidental type, the count, the order and each one's
 *          line or space, with an explanation of the first problem.
 */
import { z } from 'zod';
import {
  allKeys,
  formatKey,
  type KeyContext,
  keyId,
  keySignature,
  type Mode as KeyMode,
  parseKeyId,
  relativeKey,
  signatureCount,
} from '../../engine/key';
import { CLEFS, type Clef, keySignatureLayout, pitchAtPosition } from '../../engine/notation';
import { formatPitchName, type PitchName } from '../../engine/pitch';
import { pick, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  Notation,
  PlacedAccidental,
  Question,
} from '../framework/types';
import { capitalise, parseWith, positionName } from './shared';

export const keySignatureParamsSchema = z.strictObject({
  /** Major keys, minor keys, or both (the prompt says which). */
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major']),
  maxSharps: z.number().int().min(0).max(7).default(7),
  maxFlats: z.number().int().min(0).max(7).default(7),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type KeySignatureParams = z.infer<typeof keySignatureParamsSchema>;

/** How many keys read mode offers: the answer and its nearest neighbours by signature. */
const CHOICE_COUNT = 6;

export interface KeySignatureData {
  key: KeyContext;
  clef: Clef;
  /** Keys offered as answers (read mode). */
  choices: KeyContext[];
}

function keysFor(params: KeySignatureParams, mode: KeyMode): KeyContext[] {
  return allKeys(mode).filter((k) => {
    const n = signatureCount(k);
    return n >= -params.maxFlats && n <= params.maxSharps;
  });
}

function generate(rng: Rng, params: KeySignatureParams, mode: Mode): Question<KeySignatureData> {
  const keyMode = pick(rng, params.keyModes);
  const keys = keysFor(params, keyMode);
  const k = pick(rng, keys);
  // The nearest signatures make the useful wrong answers (one sharp more or fewer, and so on).
  const distance = (c: KeyContext) => Math.abs(signatureCount(c) - signatureCount(k));
  const choices = [...keys]
    .sort((a, b) => distance(a) - distance(b) || signatureCount(a) - signatureCount(b))
    .slice(0, CHOICE_COUNT)
    .sort((a, b) => signatureCount(a) - signatureCount(b));
  const clef = pick(rng, params.clefs);
  const data: KeySignatureData = { key: k, clef, choices };
  const modeWord = keyMode === 'major' ? 'major' : 'minor';
  return {
    id: `${keyId(k)}-${clef}-${mode}`,
    generator: keySignatureGenerator.id,
    mode,
    prompt:
      mode === 'write'
        ? { text: `Write the key signature of ${formatKey(k)} (${clef} clef).` }
        : { text: `Which ${modeWord} key has this key signature?`, staff: signatureStaff(data) },
    input:
      mode === 'write'
        ? { kind: 'keySignature', clef, maxAccidentals: 7 }
        : {
            kind: 'choice',
            options: choices.map((c) => ({ id: keyId(c), label: formatKey(c) })),
          },
    data,
  };
}

function signatureStaff(d: KeySignatureData): Notation {
  return { clef: d.clef, keySignature: d.key, columns: [] };
}

function list(names: readonly PitchName[]): string {
  return names.map(formatPitchName).join(' ');
}

/** How to get from the signature to the key, the way the book teaches it. */
export function explainSignature(k: KeyContext): string {
  const major = k.mode === 'major' ? k : relativeKey(k);
  const { count, accidentals } = keySignature(major);
  const what =
    count === 0
      ? 'No sharps or flats'
      : `${Math.abs(count)} ${count > 0 ? 'sharp' : 'flat'}${Math.abs(count) === 1 ? '' : 's'} (${list(accidentals)})`;
  let rule: string;
  if (count === 0) rule = 'is C major';
  else if (count > 0) {
    const last = accidentals.at(-1) as PitchName;
    rule = `is ${formatKey(major)}: the last sharp, ${formatPitchName(last)}, is the 7th note, a half step below the key note`;
  } else if (count === -1) rule = 'is F major (one flat is the one to remember)';
  else {
    const secondLast = accidentals.at(-2) as PitchName;
    rule = `is ${formatKey(major)}: the second-to-last flat, ${formatPitchName(secondLast)}, names the key`;
  }
  const minor =
    k.mode === 'minor' ? `; its relative minor, a minor 3rd lower, is ${formatKey(k)}` : '';
  return `${what} ${rule}${minor}.`;
}

function result(
  d: KeySignatureData,
  correct: boolean,
  message: string,
  given?: string,
): CheckResult {
  return {
    correct,
    feedback: { message, answer: signatureStaff(d), audio: [] },
    ...(correct || !given
      ? {}
      : { confusion: { topic: 'keySignature', expected: formatKey(d.key), given } }),
  };
}

function checkChoice(d: KeySignatureData, id: string): CheckResult {
  const expected = keyId(d.key);
  if (id === expected)
    return result(d, true, `Yes: ${formatKey(d.key)}. ${explainSignature(d.key)}`);
  const guess = parseKeyId(id);
  return result(
    d,
    false,
    `It's ${formatKey(d.key)}, not ${formatKey(guess)}. ${explainSignature(d.key)}`,
    formatKey(guess),
  );
}

function placed(d: { clef: Clef }, a: PlacedAccidental): string {
  const letter = pitchAtPosition(a.position, d.clef).letter;
  return formatPitchName({ letter, accidental: a.accidental });
}

/**
 * A written key signature against a key's: right, or the first problem (accidental type, count, order, each
 * one's line or space) in a sentence. `summary` names what was written ("F♯ C♯"). Also used by the
 * modulation drill's "write the signature of a closely related key" (M6c).
 */
export function judgeSignature(
  key: KeyContext,
  clef: Clef,
  given: readonly PlacedAccidental[],
): { correct: boolean; message: string; summary: string } {
  const d = { key, clef };
  const expected = keySignatureLayout(d.key, d.clef);
  const name = formatKey(d.key);
  const want = list(keySignature(d.key).accidentals);
  const summary = given.map((a) => placed(d, a)).join(' ') || 'nothing';
  const fail = (why: string) => ({ correct: false, message: why, summary });

  if (expected.length === 0) {
    return given.length === 0
      ? { correct: true, message: `Yes: ${name} has no sharps or flats.`, summary }
      : fail(`The key of ${name} has no sharps or flats: leave the signature empty.`);
  }
  const sharps = (expected[0]?.accidental ?? 0) > 0;
  const kind = sharps ? 'sharp' : 'flat';
  const order = sharps ? 'F C G D A E B' : 'B E A D G C F';
  if (given.some((a) => a.accidental !== (sharps ? 1 : -1))) {
    return fail(`The key of ${name} uses ${kind}s (${want}), not ${sharps ? 'flats' : 'sharps'}.`);
  }
  for (const [i, e] of expected.entries()) {
    const g = given[i];
    const wantName = formatPitchName({ letter: e.letter, accidental: e.accidental });
    if (!g) {
      return fail(
        `The key of ${name} has ${expected.length} ${kind}s (${want}); you wrote ${given.length}. Next comes ${wantName}.`,
      );
    }
    const gLetter = pitchAtPosition(g.position, d.clef).letter;
    if (gLetter !== e.letter) {
      return fail(
        `${capitalise(kind)}s always come in the order ${order}: ${kind} ${i + 1} is ${wantName}, not ${placed(d, g)}.`,
      );
    }
    if (g.position !== e.position) {
      return fail(
        `${wantName} is right, but in a ${d.clef}-clef key signature it goes on ${positionName(e.position)}, not ${positionName(g.position)}.`,
      );
    }
  }
  if (given.length > expected.length) {
    return fail(
      `The key of ${name} has only ${expected.length} ${kind}${expected.length === 1 ? '' : 's'} (${want}).`,
    );
  }
  return { correct: true, message: `Yes: ${want}. ${explainSignature(d.key)}`, summary };
}

function checkWritten(d: KeySignatureData, given: readonly PlacedAccidental[]): CheckResult {
  const { correct, message, summary } = judgeSignature(d.key, d.clef, given);
  return result(d, correct, message, correct ? undefined : summary);
}

function check(q: Question<KeySignatureData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id);
    case 'keySignature':
      return checkWritten(q.data, answer.accidentals);
    default:
      throw new Error(`Key signature questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<KeySignatureData>): Answer {
  if (q.input.kind === 'keySignature') {
    return {
      kind: 'keySignature',
      accidentals: keySignatureLayout(q.data.key, q.data.clef).map(({ position, accidental }) => ({
        position,
        accidental,
      })),
    };
  }
  return { kind: 'choice', id: keyId(q.data.key) };
}

export const keySignatureGenerator: Generator<KeySignatureParams, KeySignatureData> = {
  id: 'keySignature',
  modes: ['read', 'write'],
  parse: (params) => parseWith(keySignatureParamsSchema, params),
  generate,
  check,
  solve,
};
