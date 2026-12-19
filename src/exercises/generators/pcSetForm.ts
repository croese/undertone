/**
 * From notes to a set (book §33.1–33.3, M9c), answered with a row of numbers. `ask` chooses among:
 * - 'integers': each note's number, in the order written;
 * - 'normal':   the normal form;
 * - 'prime':    the prime form. The six set classes whose prime form depends on whose method you use aren't asked.
 */
import { z } from 'zod';
import { formatPitchName, parsePitchName, type Pitch, pitchClass } from '../../engine/pitch';
import {
  findNormalForm,
  findPrimeForm,
  formatPrime,
  formatSet,
  forteOwnForm,
  fromZero,
  orderings,
  pcNames,
  samePcs,
  setClassOf,
  spellPcs,
  toPcSet,
} from '../../engine/setTheory';
import { pick, randomInt, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  NumbersFormat,
  Question,
} from '../framework/types';
import { line, naturalsFirst, randomPcs, risingLine } from './pcSetShared';
import { parseWith } from './shared';

const ASKS = ['integers', 'normal', 'prime'] as const;

export const pcSetFormParamsSchema = z.strictObject({
  ask: z.array(z.enum(ASKS)).min(1),
  /** How many different pitch classes. */
  sizes: z.array(z.number().int().min(3).max(6)).min(1),
  /** Sometimes write one note twice, an octave apart: it counts once. */
  doubled: z.boolean().default(false),
});
export type PcSetFormParams = z.infer<typeof pcSetFormParamsSchema>;

export interface PcSetFormData {
  ask: PcSetFormParams['ask'][number];
  notes: Pitch[];
  /** The right row. */
  values: number[];
}

const FORMATS: Record<PcSetFormData['ask'], NumbersFormat> = {
  integers: 'list',
  normal: 'set',
  prime: 'prime',
};

/** Enharmonic spellings, for reading note names as numbers: E♯ is 5, C♭ is 11. */
const ODD_NAMES: Record<number, string> = { 0: 'B♯', 4: 'F♭', 5: 'E♯', 11: 'C♭' };

/** Notes in random octaves around the treble staff, C4 to B5. */
function writeNotes(
  rng: Rng,
  pcs: readonly number[],
  params: PcSetFormParams,
  odd: boolean,
): Pitch[] {
  const names = spellPcs(pcs);
  const oddAt = odd ? names.findIndex((_, i) => ODD_NAMES[pcs[i] ?? -1] !== undefined) : -1;
  const letters = names.filter((_, i) => i !== oddAt).map((n) => n.letter);
  const notes = names.map((name, i) => {
    const other = ODD_NAMES[pcs[i] ?? -1];
    const swapped = other && i === oddAt ? parsePitchName(other) : name;
    const used = letters.includes(swapped.letter) ? name : swapped;
    return { ...used, octave: 4 + randomInt(rng, 2) };
  });
  const [first] = notes;
  if (params.doubled && first && randomInt(rng, 2) === 0)
    notes.push({ ...first, octave: first.octave === 4 ? 5 : 4 });
  return naturalsFirst(notes);
}

function generate(rng: Rng, params: PcSetFormParams, mode: Mode): Question<PcSetFormData> {
  const ask = pick(rng, params.ask);
  let pcs = randomPcs(rng, pick(rng, params.sizes));
  for (;;) {
    const c = setClassOf(pcs);
    if (ask !== 'prime' || (c && !forteOwnForm(c))) break;
    pcs = randomPcs(rng, pcs.length);
  }
  const notes = writeNotes(
    rng,
    pcs,
    { ...params, doubled: params.doubled && ask !== 'integers' },
    ask === 'integers',
  );
  const values =
    ask === 'integers'
      ? notes.map(pitchClass)
      : ask === 'normal'
        ? findNormalForm(pcs).pcs
        : findPrimeForm(pcs).prime;
  return {
    id: `${ask}-${notes.map((n) => formatPitchName(n) + String(n.octave)).join('')}-${mode}`,
    generator: pcSetFormGenerator.id,
    mode,
    prompt: {
      text:
        ask === 'integers'
          ? 'Write these notes as numbers, in order (C is 0).'
          : `What is the ${ask} form of these notes?`,
      staff: line(notes),
    },
    input: {
      kind: 'numbers',
      format: FORMATS[ask],
      ...(ask === 'integers' ? { length: values.length } : {}),
    },
    data: { ask, notes, values },
  };
}

const halfSteps = (n: number) => `${String(n)} half step${n === 1 ? '' : 's'}`;
const span = (pcs: readonly number[]) => fromZero(pcs).at(-1) ?? 0;
const digits = (pcs: readonly number[]) => pcs.join(' ');

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

/** Why this is the normal form: its span, and for each order with the same span, the comparison that settled it. */
export function whyNormal(pcs: readonly number[]): string {
  const n = findNormalForm(pcs);
  const last = n.sizes.length - 1;
  const text = `${formatSet(n.pcs)} spans ${halfSteps(n.sizes[last] ?? 0)} from first to last`;
  if (n.settledBy === 'span') return `${text}, less than any other order.`;
  const reasons = orderings(pcs)
    .filter((o) => o.sizes[last] === n.sizes[last] && o.pcs[0] !== n.pcs[0])
    .map((o) => {
      const at = o.sizes.findLastIndex((size, i) => size !== n.sizes[i]);
      if (at < 0)
        return `${formatSet(o.pcs)} is just as compact, so the lower first number decides.`;
      const which = at === last - 1 ? 'next-to-last' : ORDINALS[at + 1];
      return `${formatSet(o.pcs)} spans ${String(o.sizes[last])} too${at < last - 1 ? ', and ties on the notes just before the last' : ''}, but its ${which ?? ''} note is ${halfSteps(o.sizes[at] ?? 0)} above the first, against ${String(n.sizes[at])}.`;
    });
  return `${text}. ${reasons.join(' ')}`;
}

function whyPrime(pcs: readonly number[]): string {
  const p = findPrimeForm(pcs);
  const end =
    p.from === 'both'
      ? 'They’re the same, so that’s the prime form.'
      : `${digits(p.prime)} is packed more to the left.`;
  return `Normal form ${formatSet(p.normal)}, from 0: ${digits(p.zeroed)}. Its inversion, from 0: ${digits(p.invertedZeroed)}. ${end}`;
}

interface Mistake {
  text: string;
  /** For Weak Spots, when it's a known slip. */
  given?: string;
}

function normalMistake(given: readonly number[], right: readonly number[]): Mistake {
  if (!samePcs(given, right)) return { text: noteMistake(given, right) };
  if (new Set(given).size < given.length) return { text: 'Write each number once.' };
  const rotation = orderings(right).some((o) => o.pcs.join() === given.join());
  if (!rotation)
    return {
      text: 'The notes are right, but they have to rise from the first, going on past 11 to 0.',
      given: 'Numbers out of order',
    };
  return span(given) > span(right)
    ? {
        text: `The notes are right, but ${formatSet(given)} spans ${halfSteps(span(given))}.`,
        given: 'A wider order',
      }
    : { text: `${formatSet(given)} ties on its span.`, given: 'The other order in a tie' };
}

function noteMistake(given: readonly number[], right: readonly number[]): string {
  const missing = right
    .filter((p) => !given.includes(p))
    .map((p) => `${String(p)} (${pcNames(p)})`);
  const extra = toPcSet(given)
    .filter((p) => !right.includes(p))
    .map((p) => `${String(p)} (${pcNames(p)})`);
  return [
    missing.length > 0 ? `You left out ${missing.join(', ')}.` : '',
    extra.length > 0 ? `${extra.join(', ')} ${extra.length > 1 ? 'aren’t' : 'isn’t'} there.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function primeMistake(given: readonly number[], pcs: readonly number[]): Mistake {
  const p = findPrimeForm(pcs);
  const same = (other: readonly number[]) => given.join() === other.join();
  if (same(p.zeroed) || same(p.invertedZeroed))
    return {
      text: `${formatPrime(given)} is one of the two to compare, but the other is more compact.`,
      given: 'The less compact inversion',
    };
  if (same(p.normal))
    return { text: 'That’s the normal form. Prime form starts from 0.', given: 'Normal form' };
  if (given[0] !== 0) return { text: 'Prime form always starts on 0.' };
  return { text: '' };
}

function check(q: Question<PcSetFormData>, answer: Answer): CheckResult {
  if (answer.kind !== 'numbers') throw new Error(`Set questions don't take ${answer.kind} answers`);
  const { ask, notes, values } = q.data;
  const given = answer.values;
  const correct = given.join() === values.join();
  const mark = correct ? 'correct' : 'expected';
  if (ask === 'integers') {
    const wrong = notes.filter((_, i) => given[i] !== values[i]);
    const each = wrong.map((n) => `${formatPitchName(n)} is ${String(pitchClass(n))}`);
    return {
      correct,
      feedback: {
        message: correct
          ? `Yes: ${values.join(', ')}.`
          : `It's ${values.join(', ')}: ${each.join(', ')}. Count half steps up from C.`,
        answer: line(notes, mark),
        audio: risingLine(values).audio.slice(0, -1),
      },
    };
  }
  const right = ask === 'normal' ? formatSet(values) : formatPrime(values);
  const why = ask === 'normal' ? whyNormal(values) : whyPrime(notes.map(pitchClass));
  const mistake: Mistake = correct
    ? { text: '' }
    : ask === 'normal'
      ? normalMistake(given, values)
      : primeMistake(given, notes.map(pitchClass));
  return {
    correct,
    feedback: {
      message: [correct ? `Yes: ${right}.` : `It's ${right}.`, mistake.text, why]
        .filter(Boolean)
        .join(' '),
      ...risingLine(values, mark),
    },
    ...(mistake.given
      ? {
          confusion: {
            topic: 'setForm',
            expected: ask === 'normal' ? 'Normal form' : 'Prime form',
            given: mistake.given,
          },
        }
      : {}),
  };
}

export const pcSetFormGenerator: Generator<PcSetFormParams, PcSetFormData> = {
  id: 'pcSetForm',
  modes: ['read'],
  parse: (params) => parseWith(pcSetFormParamsSchema, params),
  generate,
  check,
  solve: ({ data }) => ({ kind: 'numbers', values: data.values }),
};
