/**
 * Set classes (book §33.4–33.6, M9c). `ask` chooses among:
 * - 'vector': the interval vector, entered as six digits;
 * - 'class':  which set class, from its prime form and Forte number (no one has to know the numbers by heart);
 * - 'z':      which set class shares this one's interval vector (the Z-relation).
 */
import { z } from 'zod';
import { pitchToMidi } from '../../engine/pitch';
import {
  complement,
  findPrimeForm,
  formatPrime,
  formatSet,
  formatVector,
  intervalPairs,
  intervalVector,
  operateOnSet,
  risingPitches,
  SET_CLASSES,
  type SetClass,
  setClassByForte,
  zPartner,
} from '../../engine/setTheory';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type Question,
} from '../framework/types';
import { line, naturalsFirst, risingLine } from './pcSetShared';
import { parseWith } from './shared';

export const setClassParamsSchema = z.strictObject({
  ask: z.array(z.enum(['vector', 'class', 'z'])).min(1),
  sizes: z.array(z.number().int().min(3).max(6)).min(1),
  /** Only these set classes, by Forte number (a targeted drill). */
  classes: z
    .array(z.string().refine((f) => setClassByForte(f) !== undefined, 'not a Forte number'))
    .min(2)
    .optional(),
});
export type SetClassParams = z.infer<typeof setClassParamsSchema>;

export interface SetClassData {
  ask: SetClassParams['ask'][number];
  pcs: number[];
  /** The right option's Forte number: the set's own class, or its Z partner's. */
  forte: string;
}

const setLabel = (c: SetClass) => `${c.forte} ${formatPrime(c.prime)}`;
/** The Forte number would give a Z-relation away: its "Z" is the answer. */
const optionLabel = (ask: SetClassData['ask'], c: SetClass) =>
  ask === 'z' ? formatPrime(c.prime) : setLabel(c);

const distance = (a: readonly number[], b: readonly number[]) =>
  a.reduce((sum, x, i) => sum + Math.abs(x - (b[i] ?? 0)), 0);

/** The right class and three others of its size, taken from the eight most like it. */
function optionsFor(rng: Rng, right: SetClass, not?: SetClass): SetClass[] {
  const others = SET_CLASSES.filter(
    (c) => c !== right && c !== not && c.prime.length === right.prime.length,
  ).sort((a, b) => distance(a.prime, right.prime) - distance(b.prime, right.prime));
  return shuffle(rng, [right, ...shuffle(rng, others.slice(0, 8)).slice(0, 3)]);
}

function generate(rng: Rng, params: SetClassParams, mode: Mode): Question<SetClassData> {
  const ask = pick(rng, params.ask);
  // No set class of three notes is Z-related.
  const sizes = ask === 'z' ? params.sizes.filter((n) => n > 3) : params.sizes;
  const size = pick(rng, sizes.length > 0 ? sizes : [4, 5, 6]);
  const only = params.classes?.flatMap((f) => setClassByForte(f) ?? []);
  const c = pick(
    rng,
    only ?? SET_CLASSES.filter((x) => x.prime.length === size && (ask !== 'z' || x.z)),
  );
  const pcs = operateOnSet(c.prime, { invert: randomInt(rng, 2) === 0, n: randomInt(rng, 12) });
  const partner = zPartner(c);
  const right = ask === 'z' && partner ? partner : c;
  const options =
    only && ask === 'class' ? only : optionsFor(rng, right, ask === 'z' ? c : undefined);
  const texts = {
    vector: 'What is the interval vector of this set?',
    class: 'Which set class is this?',
    z: `This is ${formatPrime(c.prime)}. Which set class has the same interval vector?`,
  };
  // In normal order these would give the prime form away, so they're shuffled.
  const notes = naturalsFirst(shuffle(rng, risingPitches(pcs)));
  return {
    id: `${ask}-${formatSet(pcs)}-${mode}`,
    generator: setClassGenerator.id,
    mode,
    prompt: { text: texts[ask], staff: line(notes) },
    input:
      ask === 'vector'
        ? { kind: 'numbers', format: 'vector', length: 6 }
        : {
            kind: 'choice',
            options: options.map((o) => ({ id: o.forte, label: optionLabel(ask, o) })),
          },
    data: { ask, pcs, forte: right.forte },
  };
}

/** "1: 2–3, 3–4; 2: 2–4": the pairs behind each count. */
function pairsText(pcs: readonly number[]): string {
  return intervalPairs(pcs)
    .flatMap((pairs, i) =>
      pairs.length > 0
        ? [`${String(i + 1)}: ${pairs.map(([a, b]) => `${String(a)}–${String(b)}`).join(', ')}`]
        : [],
    )
    .join('; ');
}

function checkVector(d: SetClassData, values: readonly number[]): CheckResult {
  const right = intervalVector(d.pcs);
  const correct = values.join() === right.join();
  const total = (d.pcs.length * (d.pcs.length - 1)) / 2;
  const sum = values.reduce((a, b) => a + b, 0);
  const hint =
    correct || sum === total
      ? ''
      : ` ${String(d.pcs.length)} notes make ${String(total)} pairs, so the digits add up to ${String(total)}; yours add up to ${String(sum)}.`;
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes' : "It's"}${correct ? ':' : ''} ${formatVector(right)}.${hint} The pairs, by interval class: ${pairsText(d.pcs)}.`,
      ...risingLine(d.pcs, correct ? 'correct' : 'expected'),
    },
  };
}

function check(q: Question<SetClassData>, answer: Answer): CheckResult {
  const d = q.data;
  if (d.ask === 'vector') {
    if (answer.kind !== 'numbers')
      throw new Error(`Interval vectors don't take ${answer.kind} answers`);
    return checkVector(d, answer.values);
  }
  if (answer.kind !== 'choice') throw new Error(`Set classes don't take ${answer.kind} answers`);
  const right = setClassByForte(d.forte);
  const given = setClassByForte(answer.id);
  if (!right) throw new Error(`No set class ${d.forte}`);
  const correct = answer.id === d.forte;
  const mark = correct ? 'correct' : 'expected';
  const name = setLabel(right);
  const said = given ? setLabel(given) : answer.id;
  const start = correct ? `Yes: ${name}.` : `It's ${name}, not ${said}.`;
  const prime = findPrimeForm(d.pcs);
  const message =
    d.ask === 'class'
      ? `${start} From 0 the set is ${prime.zeroed.join(' ')}${prime.from === 'both' ? ', and so is its inversion.' : ` and its inversion ${prime.invertedZeroed.join(' ')}; the prime form is the one packed more to the left.`}`
      : `${start} Both have the vector ${formatVector(right.vector)}${given && !correct ? `; ${said} has ${formatVector(given.vector)}` : ''}.${right.prime.length === 6 ? ` A shortcut with six notes: the partner is the set class of the notes left out, here ${formatSet(complement(d.pcs))}.` : ''}`;
  return {
    correct,
    feedback: {
      message,
      ...(d.ask === 'class'
        ? risingLine(d.pcs, mark)
        : {
            answer: risingLine(right.prime, mark).answer,
            audio: [d.pcs, right.prime].map((pcs) => risingPitches(pcs).map(pitchToMidi)),
          }),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: d.ask === 'z' ? 'zRelation' : 'setClass',
            expected: name,
            given: said,
          },
        }),
  };
}

export const setClassGenerator: Generator<SetClassParams, SetClassData> = {
  id: 'setClass',
  modes: ['read'],
  parse: (params) => parseWith(setClassParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'setClass') return null;
    const forte = (label: string) => setClassByForte(label.split(' ')[0] ?? '')?.forte;
    const classes = confusedPair(forte(c.expected), forte(c.given));
    return classes ? { ...params, ask: ['class'], classes } : null;
  },
  generate,
  check,
  solve: ({ data }) =>
    data.ask === 'vector'
      ? { kind: 'numbers', values: intervalVector(data.pcs) }
      : { kind: 'choice', id: data.forte },
};
