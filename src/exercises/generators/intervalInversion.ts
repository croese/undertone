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
  /** The intervals to invert. The wrong answers come from these and their inversions first. */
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

const QUALITY_ORDER = ['d', 'm', 'P', 'M', 'A'];

const same = (a: SpelledInterval, b: SpelledInterval) =>
  a.number === b.number && a.quality === b.quality;

/** "a major 3rd", "an augmented 4th". */
function named(i: SpelledInterval): string {
  return `${i.quality === 'A' ? 'an' : 'a'} ${intervalLongName(i)}`;
}

/** The intervals everyone meets: wrong answers for the sizes a drill (or a targeted one) doesn't ask about. */
const EVERYDAY = 'P1 m2 M2 m3 M3 P4 P5 m6 M6 m7 M7 P8'.split(' ').map(parseInterval);

/**
 * The answer and three slips: the interval itself, the right size with the wrong quality (not flipped, if there is one),
 * and wrong sizes, as when sizes are added up to 8 or 10. A wrong size falls above or below the answer by chance:
 * always on one side, the biggest or smallest choice would give the answer away. And half the time it's a wrong size that
 * comes in two qualities, or the size offered twice would always be the right one.
 */
function choicesFor(
  rng: Rng,
  interval: SpelledInterval,
  pool: readonly SpelledInterval[],
): SpelledInterval[] {
  const answer = invertInterval(interval);
  const chosen = [answer, interval];
  /** One interval of a size, not chosen yet: from the drill if it has one, of this quality if possible. */
  const ofSize = (
    size: number,
    quality: string,
    besides?: SpelledInterval,
  ): SpelledInterval | undefined => {
    const taken = besides ? [...chosen, besides] : chosen;
    const left = (from: readonly SpelledInterval[]) =>
      from.filter((i) => i.number === size && !taken.some((c) => same(c, i)));
    const drill = left(pool);
    const options = drill.length > 0 ? drill : left(EVERYDAY);
    return (
      options.find((i) => i.quality === quality) ??
      (options.length > 0 ? pick(rng, options) : undefined)
    );
  };
  const inOrder = () =>
    chosen.sort(
      (a, b) =>
        a.number - b.number || QUALITY_ORDER.indexOf(a.quality) - QUALITY_ORDER.indexOf(b.quality),
    );

  /** The nearest wrong size on one side of the answer that has two qualities to offer, as the right size would. */
  const pairBeyond = (side: number): SpelledInterval[] | undefined => {
    for (let size = answer.number + side; size >= 1 && size <= 8; size += side) {
      const first = ofSize(size, answer.quality);
      const second = first && ofSize(size, interval.quality, first);
      if (second) return [first, second];
    }
    return undefined;
  };
  const sameSize = ofSize(answer.number, interval.quality);
  if (sameSize && pick(rng, [true, false])) {
    const side = pick(rng, [-1, 1]);
    const pair = pairBeyond(side) ?? pairBeyond(-side);
    if (pair) {
      chosen.push(...pair);
      return inOrder();
    }
  }
  if (sameSize) chosen.push(sameSize);

  /** The nearest wrong size on one side of the answer. */
  const beyond = (side: number): SpelledInterval | undefined => {
    for (let size = answer.number + side; size >= 1 && size <= 8; size += side) {
      if (chosen.some((c) => c.number === size && !same(c, interval))) continue;
      const found = ofSize(size, answer.quality);
      if (found) return found;
    }
    return undefined;
  };
  // Two wrong sizes: both below, one each side or both above, equally often. One: below or above.
  const sides = sameSize
    ? pick(rng, [[-1], [1]])
    : pick(rng, [
        [-1, -1],
        [-1, 1],
        [1, 1],
      ]);
  for (const side of sides) {
    const wrong = beyond(side) ?? beyond(-side);
    if (wrong) chosen.push(wrong);
  }
  return inOrder();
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
    choices: choicesFor(rng, interval, pool),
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
      ? {
          kind: 'staff',
          clef,
          given: [[kept(data)]],
          maxColumns: 2,
          maxNotesPerColumn: 1,
          // A keyboard can't tell D♯ from E♭, and the prompt says which one it is.
          playedAs: [moved(data), kept(data)],
        }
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
  else if (chosen.number + d.interval.number === 10)
    slip = ' Those sizes add up to 10, one too many.';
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
        params.intervals.find((t) => formatInterval(invertInterval(parseInterval(t))) === name) ??
        // A wrong answer can be an interval the drill doesn't ask about.
        EVERYDAY.map((i) => formatInterval(invertInterval(i))).find(
          (t) => formatInterval(invertInterval(parseInterval(t))) === name,
        );
      const pair = confusedPair(source(c.expected), source(c.given));
      return pair ? { ...params, intervals: pair } : null;
    },
    generate,
    check,
    solve,
  };
