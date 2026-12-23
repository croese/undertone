/**
 * The size of an interval (book §5.1), before its quality: count the letters, both ends included. Sharps and flats don't
 * change it.
 * - read:  two notes on the staff → unison, 2nd … octave, or with `sizes` past 8, 9th to 13th.
 * - write: "Write a 6th above D4". Any accidental is accepted: only the line or space counts.
 */
import { z } from 'zod';
import { directionBetween, intervalBetween, ordinal, type Direction } from '../../engine/interval';
import { CLEFS, type Clef, clefRange } from '../../engine/notation';
import {
  formatPitch,
  letterAt,
  type Pitch,
  pitchAtStep,
  samePitch,
  staffStep,
} from '../../engine/pitch';
import { pick, type Rng } from '../framework/rng';
import {
  type Answer,
  type CheckResult,
  confusedPair,
  type Generator,
  type Mode,
  type NotatedColumn,
  type Notation,
  type Question,
} from '../framework/types';
import { capitalise, parseWith } from './shared';

/** Sizes are answered by typing them, and a unison's 1 is also how 10 to 13 start: they can't be offered together. */
const typeable = (sizes: readonly number[]) => !sizes.includes(1) || sizes.every((n) => n < 10);

export const intervalSizeParamsSchema = z.strictObject({
  /** Sizes to ask about, 1 = unison, 8 = octave, 10 = 10th; also the answer buttons. */
  sizes: z
    .array(z.number().int().min(1).max(13))
    .min(1)
    .refine(typeable, 'no unison with sizes from 10 up: typing 1 starts "10"')
    .default([1, 2, 3, 4, 5, 6, 7, 8]),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  directions: z
    .array(z.enum(['up', 'down']))
    .min(1)
    .default(['up']),
  /** Sharps and flats on the notes, which don't change the size. */
  accidentals: z.boolean().default(false),
});

export type IntervalSizeParams = z.infer<typeof intervalSizeParamsSchema>;

type NoteMark = NotatedColumn['notes'][number]['mark'];

export interface IntervalSizeData {
  start: Pitch;
  end: Pitch;
  size: number;
  direction: Direction;
  clef: Clef;
  /** The two notes are drawn as one chord. */
  together: boolean;
  choices: number[];
}

/** "a 6th", "an octave", "an 11th", "a unison". */
export function sizeWithArticle(size: number): string {
  return `${size === 8 || size === 11 ? 'an' : 'a'} ${ordinal(size)}`;
}

const sizeBetween = (a: Pitch, b: Pitch) => Math.abs(staffStep(a) - staffStep(b)) + 1;

/** An interval with an everyday name: no doubly augmented ones, and none whose upper note sounds no higher. */
function usual(a: Pitch, b: Pitch): boolean {
  try {
    const { number, quality } = intervalBetween(a, b);
    return ['P', 'M', 'm', 'A', 'd'].includes(quality) && !(number <= 2 && quality === 'd');
  } catch {
    return false;
  }
}

function generate(rng: Rng, params: IntervalSizeParams, mode: Mode): Question<IntervalSizeData> {
  const size = pick(rng, params.sizes);
  const clef = pick(rng, params.clefs);
  const direction = pick(rng, params.directions);
  const [low, high] = clefRange(clef).map(staffStep) as [number, number];
  const sign = direction === 'up' ? 1 : -1;
  const steps = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((s) => {
    const other = s + sign * (size - 1);
    return other >= low && other <= high;
  });
  const step = pick(rng, steps);
  const signs = params.accidentals ? [-1, 0, 1] : [0];
  const pairs = signs.flatMap((a) =>
    // A size to write has no accidental of its own: any will do.
    (mode === 'write' ? [0] : signs)
      .map((b): [Pitch, Pitch] => [pitchAtStep(step, a), pitchAtStep(step + sign * (size - 1), b)])
      .filter(([a_, b_]) => usual(a_, b_)),
  );
  const [start, end] = pick(rng, pairs);
  const data: IntervalSizeData = {
    start,
    end,
    size,
    direction,
    clef,
    // Two notes on one line or space don't show as two when they're together.
    together: mode === 'read' && size > 1 && rng.next() < 0.5,
    choices: [...params.sizes].sort((a, b) => a - b),
  };
  return {
    id: `${formatPitch(start)}-${formatPitch(end)}-${clef}-${mode}`,
    generator: intervalSizeGenerator.id,
    mode,
    prompt:
      mode === 'write'
        ? {
            text: `Write ${task(data)}. Only the size counts, so you can leave out sharps and flats.`,
          }
        : { text: 'What size is this interval?', staff: notation(data) },
    input:
      mode === 'write'
        ? { kind: 'staff', clef, given: [[start]], maxColumns: 2, maxNotesPerColumn: 1 }
        : {
            kind: 'choice',
            // The number to type is the size itself, also when the first size isn't 1.
            options: data.choices.map((n) => ({
              id: String(n),
              label: capitalise(ordinal(n)),
              key: String(n),
            })),
          },
    data,
  };
}

/** "a 6th above D4", "a unison with D4". */
function task(d: IntervalSizeData): string {
  const where = d.size === 1 ? 'with' : d.direction === 'up' ? 'above' : 'below';
  return `${sizeWithArticle(d.size)} ${where} ${formatPitch(d.start)}`;
}

function notation(d: IntervalSizeData, mark?: NoteMark, end = d.end): Notation {
  const notes = [d.start, end].map((pitch) => ({ pitch, ...(mark ? { mark } : {}) }));
  return {
    clef: d.clef,
    columns: d.together ? [{ notes }] : notes.map((n) => ({ notes: [n] })),
  };
}

/** Lines have even staff steps in every clef (E4 in treble, G2 in bass, F3 in alto, D3 in tenor). */
const onLine = (p: Pitch) => staffStep(p) % 2 === 0;

/** "E4–C5: E F G A B C = 6 letter names → a 6th. One note is on a line and one in a space, so the size is even." */
export function explainSize(a: Pitch, b: Pitch): string {
  const [low, high] = staffStep(a) <= staffStep(b) ? [a, b] : [b, a];
  const size = sizeBetween(a, b);
  const pair = `${formatPitch(low)}–${formatPitch(high)}`;
  if (size === 1) return `${pair}: the same letter in the same place, so it's a unison.`;
  const letters = Array.from({ length: size }, (_, i) => letterAt(staffStep(low) + i)).join(' ');
  const count =
    size <= 8
      ? `${letters} = ${String(size)} letter names → ${sizeWithArticle(size)}.`
      : `an octave and ${sizeWithArticle(size - 7)}. Add 7 to the small size: ${String(size - 7)} + 7 = ${String(size)}, ${sizeWithArticle(size)}.`;
  const place =
    size % 2 === 1
      ? `Both notes are ${onLine(low) ? 'on lines' : 'in spaces'}, so the size is odd.`
      : 'One note is on a line and one in a space, so the size is even.';
  const signs =
    a.accidental !== 0 || b.accidental !== 0 ? " Sharps and flats don't change the size." : '';
  return `${pair}: ${count} ${place}${signs}`;
}

function result(
  d: IntervalSizeData,
  correct: boolean,
  message: string,
  extra: { given?: Notation; confused?: number; end?: Pitch } = {},
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: notation(d, correct ? 'correct' : 'expected', extra.end),
      ...(extra.given ? { given: extra.given } : {}),
      audio: [],
    },
    ...(correct || extra.confused === undefined
      ? {}
      : {
          confusion: {
            topic: 'intervalSize',
            expected: ordinal(d.size),
            given: ordinal(extra.confused),
          },
        }),
  };
}

function checkWritten(d: IntervalSizeData, columns: readonly (readonly Pitch[])[]): CheckResult {
  const notes = columns.flat();
  const [first, second] = notes;
  const start = formatPitch(d.start);
  const kept = first !== undefined && samePitch(first, d.start);
  const given = (ok: boolean): Notation => ({
    clef: d.clef,
    columns: notes.map((pitch, i) => ({
      notes: [{ pitch, mark: ok || (i === 0 && kept) ? 'correct' : 'wrong' }],
    })),
  });
  if (!kept || !second || notes.length !== 2)
    return result(d, false, `Keep ${start} and write one note after it: ${formatPitch(d.end)}.`, {
      given: given(false),
    });
  if (staffStep(second) === staffStep(d.end))
    return result(d, true, `Yes. ${explainSize(d.start, second)}`, {
      given: given(true),
      end: second,
    });
  const size = sizeBetween(d.start, second);
  const target = `${capitalise(task(d))} is ${formatPitch(d.end)}. ${explainSize(d.start, d.end)}`;
  const wrongSide = size > 1 && d.size > 1 && directionBetween(d.start, second) !== d.direction;
  const what = wrongSide
    ? `${formatPitch(second)} is ${d.direction === 'up' ? 'below' : 'above'} ${start}.`
    : `${start} to ${formatPitch(second)} is ${sizeWithArticle(size)}.`;
  return result(d, false, `${what} ${target}`, {
    given: given(false),
    ...(wrongSide || size === d.size ? {} : { confused: size }),
  });
}

function check(q: Question<IntervalSizeData>, answer: Answer): CheckResult {
  const d = q.data;
  switch (answer.kind) {
    case 'choice': {
      const chosen = Number(answer.id);
      if (chosen === d.size) return result(d, true, `Yes. ${explainSize(d.start, d.end)}`);
      return result(
        d,
        false,
        `It's ${sizeWithArticle(d.size)}, not ${sizeWithArticle(chosen)}. ${explainSize(d.start, d.end)}`,
        { confused: chosen },
      );
    }
    case 'staff':
      return checkWritten(d, answer.columns);
    default:
      throw new Error(`Interval size questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<IntervalSizeData>): Answer {
  const d = q.data;
  return q.input.kind === 'choice'
    ? { kind: 'choice', id: String(d.size) }
    : { kind: 'staff', columns: [[d.start], [d.end]] };
}

export const intervalSizeGenerator: Generator<IntervalSizeParams, IntervalSizeData> = {
  id: 'intervalSize',
  modes: ['read', 'write'],
  parse: (params) => parseWith(intervalSizeParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'intervalSize') return null;
    const size = (name: string) =>
      Array.from({ length: 13 }, (_, i) => i + 1).find((n) => ordinal(n) === name);
    const pair = confusedPair(size(c.expected), size(c.given));
    return pair && typeable(pair) ? { ...params, sizes: pair } : null;
  },
  generate,
  check,
  solve,
};
