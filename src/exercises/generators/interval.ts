/**
 * Interval questions (book ch. 5), in all four modes:
 * - read:  a staff shows two notes → pick the interval.
 * - hear:  two notes play (one after the other, or together) → pick the interval.
 * - write: "Write a M3 above E4" → add the note on a staff that already shows E4.
 * - play:  "Play a M3 above E4" → play both notes on a keyboard (together or one after the other).
 *
 * Read and write check spelling (E–G♯ is a M3, E–A♭ a d4). Hear and play compare sounds only, as PLAN §5
 * strategy 1 says, and show the expected spelling in the feedback.
 */
import { z } from 'zod';
import {
  type Direction,
  formatInterval,
  intervalBetween,
  intervalFromSemitones,
  intervalLongName,
  intervalName,
  intervalSemitones,
  ordinal,
  parseInterval,
  type SpelledInterval,
  transpose,
} from '../../engine/interval';
import { CLEFS, type Clef, clefRange } from '../../engine/notation';
import {
  formatPitch,
  LETTERS,
  parsePitch,
  type Pitch,
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../engine/pitch';
import { pick, type Rng } from '../framework/rng';
import { capitalise, isPitchText, parseWith, spellLike, withOctaveHint } from './shared';
import type {
  Answer,
  CheckResult,
  ChoiceOption,
  Generator,
  Mode,
  Notation,
  NotatedColumn,
  PlaySteps,
  Question,
} from '../framework/types';
import { confusedPair } from '../framework/types';

const intervalText = z.string().refine((t) => {
  try {
    const i = parseInterval(t);
    return i.number <= 8;
  } catch {
    return false;
  }
}, 'a simple interval name such as "M3", "P5", "A4" (up to an octave)');

const pitchText = z.string().refine(isPitchText, 'a note with octave such as "C4"');

export const intervalParamsSchema = z.strictObject({
  /** Intervals to ask about; also the answer buttons in read and hear modes. */
  intervals: z.array(intervalText).min(1),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  directions: z
    .array(z.enum(['up', 'down']))
    .min(1)
    .default(['up']),
  /** melodic = one note after the other; harmonic = together. */
  styles: z
    .array(z.enum(['melodic', 'harmonic']))
    .min(1)
    .default(['melodic', 'harmonic']),
  /** Largest accidental on either note (1 = sharps and flats, 2 = also double sharps/flats). */
  maxAccidental: z.number().int().min(0).max(2).default(1),
  /** Largest accidental on the note you start from. */
  startMaxAccidental: z.number().int().min(0).max(2).optional(),
  /** Lowest and highest notes, e.g. ["C4", "C5"]; always also within the clef's two ledger lines. */
  range: z.tuple([pitchText, pitchText]).optional(),
});

export type IntervalParams = z.infer<typeof intervalParamsSchema>;
type Style = 'melodic' | 'harmonic';

export interface IntervalData {
  interval: SpelledInterval;
  direction: Direction;
  style: Style;
  clef: Clef;
  /** The note you start from (sounds first in a melodic interval). */
  start: Pitch;
  /** The other note. */
  end: Pitch;
  /** The intervals offered as answers. */
  choices: SpelledInterval[];
}

const QUALITY_ORDER = ['dd', 'd', 'm', 'M', 'P', 'A', 'AA'];

function sortIntervals(list: SpelledInterval[]): SpelledInterval[] {
  return [...list].sort(
    (a, b) =>
      a.number - b.number || QUALITY_ORDER.indexOf(a.quality) - QUALITY_ORDER.indexOf(b.quality),
  );
}

function within(p: Pitch, [low, high]: [Pitch, Pitch]): boolean {
  const step = staffStep(p);
  const midi = pitchToMidi(p);
  return (
    step >= staffStep(low) &&
    step <= staffStep(high) &&
    midi >= pitchToMidi(low) - 2 &&
    midi <= pitchToMidi(high) + 2
  );
}

/** All start notes that make the interval within range and accidental limits. */
function startCandidates(
  params: IntervalParams,
  interval: SpelledInterval,
  direction: Direction,
  clef: Clef,
): { start: Pitch; end: Pitch }[] {
  const clefLimits = clefRange(clef);
  const range: [Pitch, Pitch] | null = params.range
    ? [parsePitch(params.range[0]), parsePitch(params.range[1])]
    : null;
  const startMax = params.startMaxAccidental ?? params.maxAccidental;
  const out: { start: Pitch; end: Pitch }[] = [];
  for (let octave = 1; octave <= 7; octave++) {
    for (const letter of LETTERS) {
      // `|| 0` turns -0 into 0, so a natural compares equal to { accidental: 0 }.
      for (let accidental = -startMax || 0; accidental <= startMax; accidental++) {
        const start: Pitch = { letter, accidental, octave };
        const end = transpose(start, interval, direction);
        if (Math.abs(end.accidental) > params.maxAccidental) continue;
        const ok = [start, end].every((p) => within(p, clefLimits) && (!range || within(p, range)));
        if (ok) out.push({ start, end });
      }
    }
  }
  return out;
}

function notationFor(
  d: IntervalData,
  marks?: (p: Pitch) => NotatedColumn['notes'][number]['mark'],
): Notation {
  const note = (pitch: Pitch) => ({ pitch, mark: marks?.(pitch) });
  const columns: NotatedColumn[] =
    d.style === 'harmonic'
      ? [{ notes: [note(d.start), note(d.end)] }]
      : [{ notes: [note(d.start)] }, { notes: [note(d.end)] }];
  return { clef: d.clef, columns };
}

function audioFor(d: IntervalData): PlaySteps {
  const a = pitchToMidi(d.start);
  const b = pitchToMidi(d.end);
  return d.style === 'harmonic' ? [[a, b]] : [[a], [b]];
}

function choiceOption(i: SpelledInterval): ChoiceOption {
  return { id: intervalName(i), label: formatInterval(i), longLabel: intervalLongName(i) };
}

/** "E4 up to G♯4: E F G = 3 letters → a 3rd; 4 half steps → major." */
export function explainInterval(a: Pitch, b: Pitch): string {
  const [low, high] = staffStep(a) <= staffStep(b) ? [a, b] : [b, a];
  const i = intervalBetween(low, high);
  const letters: string[] = [];
  for (let s = staffStep(low); s <= staffStep(high); s++) letters.push(LETTERS[s % 7] as string);
  const semitones = pitchToMidi(high) - pitchToMidi(low);
  const letterPart =
    i.number <= 8
      ? `${letters.join(' ')} = ${i.number} letter name${i.number === 1 ? '' : 's'}`
      : `${i.number} letter names`;
  const size = ordinal(i.number);
  const article = /^(octave|unison|8|11|18)/.test(size) ? (size === 'unison' ? 'a' : 'an') : 'a';
  return `${formatPitch(low)}–${formatPitch(high)}: ${letterPart} → ${article} ${size}; ${semitones} half step${semitones === 1 ? '' : 's'} → ${intervalLongName(i)}.`;
}

function describeTask(d: IntervalData): string {
  return `a ${intervalLongName(d.interval)} ${d.direction === 'up' ? 'above' : 'below'} ${formatPitch(d.start)}`;
}

function generate(rng: Rng, params: IntervalParams, mode: Mode): Question<IntervalData> {
  const choices = sortIntervals(params.intervals.map(parseInterval));
  // Retry other combinations if one has no notes in range (e.g. a P8 down in a narrow range).
  for (let attempt = 0; attempt < 50; attempt++) {
    const interval = pick(rng, choices);
    const direction = pick(rng, params.directions);
    const clef = pick(rng, params.clefs);
    const style = pick(rng, params.styles);
    const candidates = startCandidates(params, interval, direction, clef);
    if (candidates.length === 0) continue;
    const { start, end } = pick(rng, candidates);
    const data: IntervalData = { interval, direction, style, clef, start, end, choices };
    return {
      id: `${intervalName(interval)}-${direction}-${formatPitch(start)}-${clef}-${style}`,
      generator: intervalGenerator.id,
      mode,
      prompt: promptFor(data, mode),
      input: inputFor(data, mode),
      data,
    };
  }
  throw new Error('No notes fit these interval params: widen the range or the clefs');
}

function promptFor(d: IntervalData, mode: Mode): Question['prompt'] {
  switch (mode) {
    case 'read':
      return { text: 'Name this interval.', staff: notationFor(d) };
    case 'hear':
      return {
        text:
          d.style === 'harmonic'
            ? 'Which interval do you hear? (two notes together)'
            : `Which interval do you hear? (two notes, the second ${d.direction === 'up' ? 'higher' : 'lower'})`,
        audio: audioFor(d),
      };
    case 'write':
      return { text: `Write ${describeTask(d)}.` };
    case 'play':
      return {
        text: `Play ${describeTask(d)}: both notes, together or one after the other.`,
        staff: { clef: d.clef, columns: [{ notes: [{ pitch: d.start }] }] },
      };
  }
}

function inputFor(d: IntervalData, mode: Mode): Question['input'] {
  switch (mode) {
    case 'read':
    case 'hear':
      return { kind: 'choice', options: d.choices.map(choiceOption) };
    case 'write':
      return {
        kind: 'staff',
        clef: d.clef,
        given: [[d.start]],
        maxColumns: 2,
        maxNotesPerColumn: 2,
      };
    case 'play':
      return { kind: 'notes', count: 2 };
  }
}

function result(
  d: IntervalData,
  correct: boolean,
  message: string,
  extra: Partial<CheckResult['feedback']> = {},
  given?: string,
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: notationFor(d, () => (correct ? 'correct' : 'expected')),
      audio: audioFor(d),
      ...extra,
    },
    ...(correct || !given
      ? {}
      : { confusion: { topic: 'interval', expected: intervalName(d.interval), given } }),
  };
}

function checkChoice(d: IntervalData, id: string, mode: Mode): CheckResult {
  const expected = intervalName(d.interval);
  const label = formatInterval(d.interval);
  if (id === expected) {
    return result(d, true, `Yes: ${label}. ${explainInterval(d.start, d.end)}`);
  }
  const chosen = parseInterval(id);
  const why =
    mode === 'hear'
      ? `A ${intervalLongName(d.interval)} spans ${intervalSemitones(d.interval)} half steps; a ${intervalLongName(chosen)} spans ${intervalSemitones(chosen)}.`
      : explainInterval(d.start, d.end);
  return result(d, false, `It's a ${label}, not a ${formatInterval(chosen)}. ${why}`, {}, id);
}

function checkStaff(d: IntervalData, columns: Pitch[][]): CheckResult {
  const notes = columns.flat();
  const startIndex = notes.findIndex((p) => samePitch(p, d.start));
  const others = notes.filter((_, i) => i !== startIndex);
  const mark = (p: Pitch) => (samePitch(p, d.end) || samePitch(p, d.start) ? 'correct' : 'wrong');
  const given: Notation = {
    clef: d.clef,
    columns: columns
      .filter((c) => c.length > 0)
      .map((c) => ({ notes: c.map((pitch) => ({ pitch, mark: mark(pitch) })) })),
  };
  const start = formatPitch(d.start);
  if (startIndex < 0) {
    return result(
      d,
      false,
      `Keep ${start} on the staff and add one note ${d.direction === 'up' ? 'above' : 'below'} it.`,
      { given },
    );
  }
  if (others.length !== 1) {
    return result(
      d,
      false,
      others.length === 0
        ? `Add one note ${d.direction === 'up' ? 'above' : 'below'} ${start}.`
        : `Write just one note besides ${start}.`,
      { given },
    );
  }
  const written = others[0] as Pitch;
  const target = `${describeTask(d)} is ${formatPitch(d.end)}`;
  if (samePitch(written, d.end)) {
    return result(d, true, `Yes: ${formatPitch(d.end)}. ${explainInterval(d.start, d.end)}`, {
      given,
    });
  }
  const wrongSide =
    (d.direction === 'up' && staffStep(written) < staffStep(d.start)) ||
    (d.direction === 'down' && staffStep(written) > staffStep(d.start));
  if (wrongSide) {
    return result(
      d,
      false,
      `${formatPitch(written)} is ${d.direction === 'up' ? 'below' : 'above'} ${start}. ${capitalise(target)}.`,
      { given },
    );
  }
  let actual: SpelledInterval | null = null;
  try {
    actual = intervalBetween(d.start, written);
  } catch {
    // Beyond doubly augmented/diminished: no name to give.
  }
  const sameSound = pitchToMidi(written) === pitchToMidi(d.end);
  const what = actual
    ? `${start} to ${formatPitch(written)} is a ${intervalLongName(actual)}`
    : `${formatPitch(written)} isn't a standard interval from ${start}`;
  const hint = sameSound
    ? ' Right sound, wrong letter: the interval number comes from counting letter names.'
    : '';
  return result(
    d,
    false,
    `${what}; ${target}.${hint} ${explainInterval(d.start, d.end)}`,
    { given },
    actual ? intervalName(actual) : formatPitch(written),
  );
}

function checkNotes(d: IntervalData, midis: number[]): CheckResult {
  const played = [...new Set(midis)].sort((a, b) => a - b);
  const startMidi = pitchToMidi(d.start);
  const endMidi = pitchToMidi(d.end);
  const expected = [startMidi, endMidi].sort((a, b) => a - b);
  const pitches = played.map((m) => spellLike(m, [d.start, d.end]));
  const given: Notation = {
    clef: d.clef,
    columns: [
      {
        notes: pitches.map((pitch) => ({
          pitch,
          mark: expected.includes(pitchToMidi(pitch)) ? 'correct' : 'wrong',
        })),
      },
    ],
  };
  const names = pitches.map(formatPitch).join(' and ');
  if (played.length === 2 && played[0] === expected[0] && played[1] === expected[1]) {
    return result(
      d,
      true,
      `Yes: ${formatPitch(d.start)}–${formatPitch(d.end)}. ${explainInterval(d.start, d.end)}`,
      { given },
    );
  }
  const target = `${capitalise(describeTask(d))} is ${formatPitch(d.end)} (${intervalSemitones(d.interval)} half steps).`;
  if (played.length !== 2) {
    return result(
      d,
      false,
      `Play exactly two notes: you played ${played.length} (${names}). ${target}`,
      { given },
    );
  }
  const span = (played[1] as number) - (played[0] as number);
  const playedInterval = intervalFromSemitones(span);
  const confusion = intervalName(playedInterval);
  if (!played.includes(startMidi)) {
    return result(
      d,
      false,
      `Start from ${formatPitch(d.start)}: you played ${names}. ${target}`,
      { given },
      confusion,
    );
  }
  return result(
    d,
    false,
    `You played ${names}: ${span} half step${span === 1 ? '' : 's'}, a ${intervalLongName(playedInterval)}. ${target}`,
    { given },
    confusion,
  );
}

function check(q: Question<IntervalData>, answer: Answer): CheckResult {
  const d = q.data;
  switch (answer.kind) {
    case 'choice':
      return checkChoice(d, answer.id, q.mode);
    case 'staff':
      return checkStaff(d, answer.columns);
    case 'notes':
      return withOctaveHint(
        checkNotes(d, answer.midis),
        [pitchToMidi(d.start), pitchToMidi(d.end)].sort((a, b) => a - b),
        [...new Set(answer.midis)].sort((a, b) => a - b),
      );
    default:
      throw new Error(`Interval questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<IntervalData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'choice':
      return { kind: 'choice', id: intervalName(d.interval) };
    case 'staff':
      return { kind: 'staff', columns: [[d.start], [d.end]] };
    default:
      return { kind: 'notes', midis: [pitchToMidi(d.start), pitchToMidi(d.end)] };
  }
}

export const intervalGenerator: Generator<IntervalParams, IntervalData> = {
  id: 'interval',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(intervalParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'interval') return null;
    const valid = (t: string) => (intervalText.safeParse(t).success ? t : undefined);
    const pair = confusedPair(valid(c.expected), valid(c.given));
    return pair ? { ...params, intervals: pair } : null;
  },
  generate,
  check,
  solve,
};
