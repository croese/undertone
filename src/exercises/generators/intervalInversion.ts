/**
 * Inverting intervals (book §5.4): the sizes add up to 9, major ↔ minor, augmented ↔ diminished, perfect stays perfect.
 * - read:  an interval on the staff, with its name → the name of its inversion.
 * - write: an interval on the staff → keep one of its notes and move the other an octave to the far side.
 */
import { z } from 'zod';
import {
  formatInterval,
  intervalBetween,
  intervalLongName,
  invertInterval,
  parseInterval,
  type SpelledInterval,
  transpose,
} from '../../engine/interval';
import { CLEFS, type Clef, clefRange } from '../../engine/notation';
import {
  formatPitch,
  formatPitchName,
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
import { parseWith } from './shared';

const intervalText = z.string().refine((t) => {
  try {
    return parseInterval(t).number <= 8;
  } catch {
    return false;
  }
}, 'a simple interval name such as "M3", "P5", "A4" (up to an octave)');

export const intervalInversionParamsSchema = z.strictObject({
  /** The intervals to invert. Their inversions, and these, are the possible answers. */
  intervals: z.array(intervalText).min(1),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  /** Largest accidental on either note. */
  maxAccidental: z.number().int().min(0).max(2).default(1),
});

export type IntervalInversionParams = z.infer<typeof intervalInversionParamsSchema>;

type NoteMark = NotatedColumn['notes'][number]['mark'];

export interface IntervalInversionData {
  interval: SpelledInterval;
  low: Pitch;
  high: Pitch;
  /** Write: the note that stays. The other one crosses to its far side. */
  keep: 'low' | 'high';
  clef: Clef;
  /** Read: the names offered. */
  choices: SpelledInterval[];
}

const CHOICE_COUNT = 4;
const QUALITY_ORDER = ['d', 'm', 'P', 'M', 'A'];

const same = (a: SpelledInterval, b: SpelledInterval) =>
  a.number === b.number && a.quality === b.quality;

/** "a major 3rd", "an augmented 4th". */
function named(i: SpelledInterval): string {
  return `${i.quality === 'A' ? 'an' : 'a'} ${intervalLongName(i)}`;
}

/**
 * The answer and up to three slips: the right size with its quality not flipped, sizes added up to 8, and the interval
 * itself; then the nearest others.
 */
function choicesFor(
  interval: SpelledInterval,
  pool: readonly SpelledInterval[],
): SpelledInterval[] {
  const answer = invertInterval(interval);
  const rank = (i: SpelledInterval) => {
    if (same(i, answer)) return 0;
    if (i.number === answer.number) return i.quality === interval.quality ? 1 : 2;
    if (i.number === answer.number - 1) return i.quality === answer.quality ? 3 : 4;
    if (same(i, interval)) return 5;
    return 6 + Math.abs(i.number - answer.number);
  };
  return [...pool]
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, CHOICE_COUNT)
    .sort(
      (a, b) =>
        a.number - b.number || QUALITY_ORDER.indexOf(a.quality) - QUALITY_ORDER.indexOf(b.quality),
    );
}

/** The two notes once `keep` stays and the other crosses over, lowest first. */
function invertedNotes(d: Pick<IntervalInversionData, 'low' | 'high' | 'keep'>): [Pitch, Pitch] {
  return d.keep === 'high'
    ? [d.high, { ...d.low, octave: d.low.octave + 1 }]
    : [{ ...d.high, octave: d.high.octave - 1 }, d.low];
}

const kept = (d: IntervalInversionData) => (d.keep === 'high' ? d.high : d.low);
const moved = (d: IntervalInversionData) => invertedNotes(d)[d.keep === 'high' ? 1 : 0];

function generate(
  rng: Rng,
  params: IntervalInversionParams,
  mode: Mode,
): Question<IntervalInversionData> {
  // A unison and an octave only swap by putting both notes in one place, which is no use to write.
  const asked = params.intervals
    .map(parseInterval)
    .filter((i) => mode === 'read' || (i.number > 1 && i.number < 8));
  const interval = pick(rng, asked);
  const clef = pick(rng, params.clefs);
  const [bottom, top] = clefRange(clef).map(staffStep) as [number, number];
  const candidates: Pick<IntervalInversionData, 'low' | 'high' | 'keep'>[] = [];
  for (let step = bottom; step <= top; step++)
    for (let a = -params.maxAccidental; a <= params.maxAccidental; a++) {
      const low = pitchAtStep(step, a);
      const high = transpose(low, interval, 'up');
      if (Math.abs(high.accidental) > params.maxAccidental) continue;
      for (const keep of ['low', 'high'] as const) {
        const all = [low, high, ...invertedNotes({ low, high, keep })].map(staffStep);
        if (all.every((s) => s >= bottom && s <= top)) candidates.push({ low, high, keep });
      }
    }
  const intervals = params.intervals.map(parseInterval);
  const pool = [...intervals, ...intervals.map(invertInterval)].filter(
    (i, at, all) => all.findIndex((x) => same(x, i)) === at,
  );
  const data: IntervalInversionData = {
    interval,
    clef,
    ...pick(rng, candidates),
    choices: choicesFor(interval, pool),
  };
  const write = mode === 'write';
  return {
    id: `${formatPitch(data.low)}-${formatPitch(data.high)}-${clef}-${mode}${write ? `-${data.keep}` : ''}`,
    generator: intervalInversionGenerator.id,
    mode,
    prompt: {
      text: write
        ? `Invert this interval: keep ${formatPitch(kept(data))}, and write the ${formatPitchName(moved(data))} on the other side of it.`
        : `This is ${named(interval)}. What does it invert to?`,
      staff: notation(clef, [data.low, data.high]),
    },
    input: write
      ? { kind: 'staff', clef, given: [[kept(data)]], maxColumns: 2, maxNotesPerColumn: 1 }
      : {
          kind: 'choice',
          options: data.choices.map((i) => ({
            id: formatInterval(i),
            label: formatInterval(i),
            longLabel: intervalLongName(i),
          })),
        },
    data,
  };
}

function notation(clef: Clef, pitches: readonly Pitch[], mark?: (i: number) => NoteMark): Notation {
  return {
    clef,
    columns: pitches.map((pitch, i) => ({
      notes: [{ pitch, ...(mark ? { mark: mark(i) } : {}) }],
    })),
  };
}

const FLIP: Record<string, string> = {
  P: 'perfect stays perfect',
  M: 'major turns into minor',
  m: 'minor turns into major',
  A: 'augmented turns into diminished',
  d: 'diminished turns into augmented',
};

/** "Sizes add up to 9 (3 + 6), and major turns into minor: a major 3rd inverts to a minor 6th." */
export function explainInversion(interval: SpelledInterval): string {
  const inverted = invertInterval(interval);
  return `Sizes add up to 9 (${String(interval.number)} + ${String(inverted.number)}), and ${FLIP[interval.quality] ?? ''}: ${named(interval)} inverts to ${named(inverted)}.`;
}

function result(
  d: IntervalInversionData,
  correct: boolean,
  message: string,
  extra: { given?: Notation; confused?: string } = {},
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: notation(d.clef, invertedNotes(d), () => (correct ? 'correct' : 'expected')),
      ...(extra.given ? { given: extra.given } : {}),
      audio: [],
    },
    ...(correct || extra.confused === undefined
      ? {}
      : {
          confusion: {
            topic: 'intervalInversion',
            expected: formatInterval(invertInterval(d.interval)),
            given: extra.confused,
          },
        }),
  };
}

function checkChoice(d: IntervalInversionData, id: string): CheckResult {
  const answer = invertInterval(d.interval);
  const why = explainInversion(d.interval);
  if (id === formatInterval(answer)) return result(d, true, `Yes. ${why}`);
  const chosen = parseInterval(id);
  let slip = '';
  if (same(chosen, d.interval)) slip = " That's the interval you started with.";
  else if (chosen.number === answer.number) slip = ' The size is right, but not the quality.';
  else if (chosen.number + d.interval.number === 8)
    slip = ' Those sizes add up to 8, but the note in both intervals is counted twice.';
  return result(d, false, `It's ${named(answer)}, not ${named(chosen)}.${slip} ${why}`, {
    confused: id,
  });
}

function checkWritten(
  d: IntervalInversionData,
  columns: readonly (readonly Pitch[])[],
): CheckResult {
  const notes = columns.flat();
  const [stay, target] = [kept(d), moved(d)];
  const [first, second] = notes;
  const keptIt = first !== undefined && samePitch(first, stay);
  const correct = keptIt && notes.length === 2 && second !== undefined && samePitch(second, target);
  const given = notation(d.clef, notes, (i) =>
    correct || (i === 0 && keptIt) ? 'correct' : 'wrong',
  );
  const why = explainInversion(d.interval);
  if (correct)
    return result(d, true, `Yes: ${invertedNotes(d).map(formatPitch).join('–')}. ${why}`, {
      given,
    });
  if (!keptIt || !second || notes.length !== 2)
    return result(
      d,
      false,
      `Keep ${formatPitch(stay)} and write one note after it: ${formatPitch(target)}. ${why}`,
      { given },
    );
  const from = d.keep === 'high' ? d.low : d.high;
  let slip = `The other note is ${formatPitch(target)}, not ${formatPitch(second)}.`;
  if (samePitch(second, from))
    slip = `That's the interval you started with. Move ${formatPitch(from)} ${d.keep === 'high' ? 'up' : 'down'} an octave, to ${formatPitch(target)}.`;
  else if (staffStep(second) === staffStep(target))
    slip = `Keep the accidental: only the octave changes, so it's ${formatPitch(target)}, not ${formatPitch(second)}.`;
  let confused: string | undefined;
  try {
    const written = intervalBetween(stay, second);
    if (written.number <= 8 && !same(written, invertInterval(d.interval)))
      confused = formatInterval(written);
  } catch {
    // Beyond doubly augmented or diminished: no name to log.
  }
  return result(d, false, `${slip} ${why}`, {
    given,
    ...(confused === undefined ? {} : { confused }),
  });
}

function check(q: Question<IntervalInversionData>, answer: Answer): CheckResult {
  switch (answer.kind) {
    case 'choice':
      return checkChoice(q.data, answer.id);
    case 'staff':
      return checkWritten(q.data, answer.columns);
    default:
      throw new Error(`Inversion questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<IntervalInversionData>): Answer {
  const d = q.data;
  return q.input.kind === 'choice'
    ? { kind: 'choice', id: formatInterval(invertInterval(d.interval)) }
    : { kind: 'staff', columns: [[kept(d)], [moved(d)]] };
}

export const intervalInversionGenerator: Generator<IntervalInversionParams, IntervalInversionData> =
  {
    id: 'intervalInversion',
    modes: ['read', 'write'],
    parse: (params) => parseWith(intervalInversionParamsSchema, params),
    // The answers mixed up are inversions: ask about the two intervals they come from.
    focus: (params, c) => {
      if (c.topic !== 'intervalInversion') return null;
      const source = (name: string) =>
        params.intervals.find((t) => formatInterval(invertInterval(parseInterval(t))) === name);
      const pair = confusedPair(source(c.expected), source(c.given));
      return pair ? { ...params, intervals: pair } : null;
    },
    generate,
    check,
    solve,
  };
