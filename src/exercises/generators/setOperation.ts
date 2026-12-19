/**
 * Transposing and inverting sets (book §33.7–33.8, M9c). `ask` chooses among:
 * - 'T' and 'TI': the set that Tₙ or TₙI gives, written as numbers or played, in any order;
 * - 'find':       which operation turns one set into the other. Read only: playing asks for a T or TI instead.
 */
import { z } from 'zod';
import { mod, pitchToMidi } from '../../engine/pitch';
import {
  formatOperation,
  formatSet,
  normalForm,
  operate,
  operateOnSet,
  operationsBetween,
  risingPitches,
  samePcs,
  type SetOperation,
  toPcSet,
} from '../../engine/setTheory';
import { spellNotes } from '../../engine/spelling';
import { pick, randomInt, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Question } from '../framework/types';
import { line, randomPcs, risingLine } from './pcSetShared';
import { parseWith } from './shared';

export const setOperationParamsSchema = z.strictObject({
  ask: z.array(z.enum(['T', 'TI', 'find'])).min(1),
  sizes: z.array(z.number().int().min(3).max(6)).min(1),
});
export type SetOperationParams = z.infer<typeof setOperationParamsSchema>;

export interface SetOperationData {
  find: boolean;
  from: number[];
  op: SetOperation;
  to: number[];
}

const mod12 = (n: number) => mod(n, 12);
const opId = (op: SetOperation) => `${op.invert ? 'I' : 'T'}${String(op.n)}`;

/** Wrong operations worth offering: the other direction, the other kind, and numbers the first notes suggest. */
function optionsFor(rng: Rng, d: SetOperationData): SetOperation[] {
  const [a0 = 0] = d.from;
  const [b0 = 0] = d.to;
  const { invert, n } = d.op;
  const tempting: SetOperation[] = [
    { invert: !invert, n },
    { invert, n: mod12(-n) },
    { invert: false, n: mod12(b0 - a0) },
    { invert: true, n: mod12(a0 + b0) },
    { invert, n: mod12(n + 1) },
    { invert: !invert, n: mod12(n + 11) },
  ];
  // T₀ changes nothing, and the two sets never match.
  const wrong = tempting.filter((op) => opId(op) !== opId(d.op) && opId(op) !== 'T0');
  const unique = [...new Map(wrong.map((op) => [opId(op), op])).values()];
  return shuffle(rng, [d.op, ...shuffle(rng, unique).slice(0, 4)]);
}

function generate(rng: Rng, params: SetOperationParams, mode: Mode): Question<SetOperationData> {
  const asks = mode === 'play' ? params.ask.filter((a) => a !== 'find') : params.ask;
  const ask = pick(rng, asks.length > 0 ? asks : (['T', 'TI'] as const));
  const find = ask === 'find';
  const size = pick(rng, params.sizes);
  const invert = ask === 'TI' || (find && randomInt(rng, 2) === 0);
  const op = { invert, n: invert ? randomInt(rng, 12) : 1 + randomInt(rng, 11) };
  let from = normalForm(randomPcs(rng, size));
  // To have one right answer, the set can't be symmetrical: only T₀ turns it into itself.
  while (find && operationsBetween(from, from).length > 1) from = normalForm(randomPcs(rng, size));
  const data: SetOperationData = { find, from, op, to: operateOnSet(from, op) };
  const name = formatOperation(op);
  const base = {
    id: `${find ? 'find' : 'do'}-${opId(op)}-${formatSet(from)}-${mode}`,
    generator: setOperationGenerator.id,
    mode,
    data,
  };
  if (find)
    return {
      ...base,
      prompt: { text: `Which operation turns ${formatSet(from)} into ${formatSet(data.to)}?` },
      input: {
        kind: 'choice',
        options: optionsFor(rng, data).map((o) => ({
          id: opId(o),
          label: formatOperation(o),
          longLabel: `T ${String(o.n)}${o.invert ? ' I' : ''}`,
        })),
      },
    };
  return {
    ...base,
    prompt: {
      text:
        mode === 'play'
          ? `Play ${name} of ${formatSet(from)}, in any octave.`
          : `What is ${name} of ${formatSet(from)}? Any order will do.`,
      staff: line(risingPitches(from)),
    },
    input: mode === 'play' ? { kind: 'notes', count: size } : { kind: 'numbers', format: 'set' },
  };
}

function working({ from, op }: SetOperationData): string {
  const n = String(op.n);
  if (!op.invert)
    return `Add ${n} to each number: ${from.map((p) => `${String(p)} → ${String(operate(p, op))}`).join(', ')}.`;
  return `Take each number from ${n}: ${from.map((p) => `${n} − ${String(p)} = ${String(operate(p, op))}`).join(', ')}${from.some((p) => op.n < p) ? ' (below 0, add 12)' : ''}.`;
}

/** Known slips, so the feedback can say what happened. */
function slip({ from, op }: SetOperationData, given: readonly number[]) {
  const is = (other: SetOperation) =>
    samePcs(
      given,
      from.map((p) => operate(p, other)),
    );
  const down = mod12(-op.n);
  if (!op.invert) return is({ invert: false, n: down }) ? DOWN : null;
  if (is({ invert: false, n: op.n })) return NOT_INVERTED;
  if (is({ invert: true, n: 0 })) return NOT_MOVED;
  return is({ invert: true, n: down }) ? WRONG_ORDER : null;
}
const DOWN = { text: 'You moved down. T goes up.', given: 'Moving down' };
const NOT_INVERTED = { text: 'You transposed without inverting.', given: 'Only transposing' };
const NOT_MOVED = { text: 'You inverted but didn’t transpose.', given: 'Only inverting' };
const WRONG_ORDER = {
  text: 'You transposed first and then inverted. Invert first.',
  given: 'Transposing before inverting',
};

function checkFind(d: SetOperationData, id: string): CheckResult {
  const right = formatOperation(d.op);
  const correct = id === opId(d.op);
  const said: SetOperation = { invert: id.startsWith('I'), n: Number(id.slice(1)) };
  const how = d.op.invert
    ? `Pair the first set’s numbers with the second’s so that every pair adds up to ${String(d.op.n)}, mod 12: ${d.from.map((p) => `${String(p)} + ${String(operate(p, d.op))}`).join(', ')}.`
    : `Every number goes up by ${String(d.op.n)}: ${d.from.map((p) => `${String(p)} → ${String(operate(p, d.op))}`).join(', ')}.`;
  const chords = [d.from, d.to].map(risingPitches);
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes: ${right}. ${how}`
        : `It's ${right}. ${formatOperation(said)} gives ${formatSet(operateOnSet(d.from, said))}. ${how}`,
      answer: {
        clef: 'treble',
        columns: chords.map((c) => ({ notes: c.map((pitch) => ({ pitch })) })),
      },
      audio: chords.map((c) => c.map(pitchToMidi)),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: 'setOperation',
            expected: d.op.invert ? 'Finding TₙI' : 'Finding Tₙ',
            given: said.invert === d.op.invert ? 'Another n' : d.op.invert ? 'A Tₙ' : 'A TₙI',
          },
        }),
  };
}

function check(q: Question<SetOperationData>, answer: Answer): CheckResult {
  const d = q.data;
  if (d.find) {
    if (answer.kind !== 'choice') throw new Error(`Finding n doesn't take ${answer.kind} answers`);
    return checkFind(d, answer.id);
  }
  if (answer.kind !== 'numbers' && answer.kind !== 'notes')
    throw new Error(`Set operations don't take ${answer.kind} answers`);
  const given = answer.kind === 'numbers' ? answer.values : answer.midis;
  const correct = samePcs(given, d.to);
  const name = `${formatOperation(d.op)} of ${formatSet(d.from)}`;
  const mistake = correct ? null : slip(d, given);
  return {
    correct,
    feedback: {
      message: [
        correct ? `Yes: ${name} is ${formatSet(d.to)}.` : `${name} is ${formatSet(d.to)}.`,
        correct ? '' : `You gave ${formatSet(toPcSet(given))}.`,
        mistake?.text ?? '',
        working(d),
      ]
        .filter(Boolean)
        .join(' '),
      ...risingLine(d.to, correct ? 'correct' : 'expected'),
      ...(answer.kind === 'notes' && !correct
        ? {
            given: {
              clef: 'grand' as const,
              columns: spellNotes(answer.midis).map((pitch, i) => ({
                notes: [
                  {
                    pitch,
                    mark: d.to.includes(mod12(answer.midis[i] ?? 0))
                      ? ('correct' as const)
                      : ('wrong' as const),
                  },
                ],
              })),
            },
          }
        : {}),
    },
    ...(mistake
      ? {
          confusion: {
            topic: 'setOperation',
            expected: d.op.invert ? 'TₙI' : 'Tₙ',
            given: mistake.given,
          },
        }
      : {}),
  };
}

export const setOperationGenerator: Generator<SetOperationParams, SetOperationData> = {
  id: 'setOperation',
  modes: ['read', 'play'],
  parse: (params) => parseWith(setOperationParamsSchema, params),
  generate,
  check,
  solve: ({ data: d, mode }) =>
    d.find
      ? { kind: 'choice', id: opId(d.op) }
      : mode === 'play'
        ? { kind: 'notes', midis: risingPitches(d.to).map(pitchToMidi) }
        : { kind: 'numbers', values: d.to },
};
