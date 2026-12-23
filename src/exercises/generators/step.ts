/**
 * Half and whole steps (book §2.1), before intervals have names:
 * - read:  two notes on the staff → a half step, a whole step, or wider than a whole step. With `kinds`, half steps are
 *          told apart by their letters: diatonic (E–F) or chromatic (F–F♯).
 * - hear:  the same, by ear, where the two kinds of half step sound alike.
 * - write: "Write the note a whole step above E4". A whole step needs the next letter; a half step can be either kind,
 *          unless `kinds` asks for one.
 * - play:  play both notes. Only the keys count.
 */
import { z } from 'zod';
import { CLEFS, type Clef, clefRange } from '../../engine/notation';
import {
  formatPitch,
  formatPitchName,
  midiToPitchCandidates,
  type Pitch,
  pitchAtStep,
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../engine/pitch';
import { pick, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  NotatedColumn,
  Notation,
  Question,
} from '../framework/types';
import { capitalise, parseWith, spellLike, withOctaveHint } from './shared';

export const stepParamsSchema = z.strictObject({
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
  directions: z
    .array(z.enum(['up', 'down']))
    .min(1)
    .default(['up']),
  /** Start on black keys too. */
  blackKeys: z.boolean().default(false),
  /** Tell diatonic and chromatic half steps apart in read and write, and use names such as E♯ and C♭. */
  kinds: z.boolean().default(false),
});

type NoteMark = NotatedColumn['notes'][number]['mark'];

export type StepParams = z.infer<typeof stepParamsSchema>;

type Size = 'diatonic' | 'chromatic' | 'whole' | 'wider';

export interface StepData {
  start: Pitch;
  end: Pitch;
  size: Size;
  clef: Clef;
  kinds: boolean;
}

const LETTER_STEPS: Record<Size, number> = { diatonic: 1, chromatic: 0, whole: 1, wider: 2 };
const HALF_STEPS: Record<Size, number> = { diatonic: 1, chromatic: 1, whole: 2, wider: 3 };

/** What to call it, when half steps are told apart and when they aren't. */
function label(size: Size, kinds: boolean): string {
  if (size === 'whole') return 'a whole step';
  if (size === 'wider') return 'wider than a whole step';
  return kinds ? `a ${size} half step` : 'a half step';
}

function optionId(size: Size, kinds: boolean): string {
  return !kinds && (size === 'diatonic' || size === 'chromatic') ? 'half' : size;
}

/** E♯, B♯, F♭ and C♭: white keys with a black key's kind of name. */
function oddName(p: Pitch): boolean {
  return ['E♯', 'B♯', 'F♭', 'C♭'].includes(formatPitchName(p));
}

/** Every pair of notes of this size in the clef's range. */
function pairs(params: StepParams, clef: Clef, size: Size): [Pitch, Pitch][] {
  const [low, high] = clefRange(clef).map(staffStep) as [number, number];
  const out: [Pitch, Pitch][] = [];
  const ok = (p: Pitch) =>
    staffStep(p) >= low && staffStep(p) <= high && (params.kinds || !oddName(p));
  for (let step = low; step <= high; step++)
    for (const a of params.blackKeys ? [-1, 0, 1] : [0])
      for (const direction of params.directions)
        for (const b of [-1, 0, 1]) {
          const sign = direction === 'up' ? 1 : -1;
          const start = pitchAtStep(step, a);
          const end = pitchAtStep(step + sign * LETTER_STEPS[size], b);
          if (
            ok(start) &&
            ok(end) &&
            (pitchToMidi(end) - pitchToMidi(start)) * sign === HALF_STEPS[size]
          )
            out.push([start, end]);
        }
  return out;
}

function generate(rng: Rng, params: StepParams, mode: Mode): Question<StepData> {
  const clef = pick(rng, params.clefs);
  const kinds = params.kinds && (mode === 'read' || mode === 'write');
  // "Wider" is only for recognizing: there's no one note to write or play.
  const recognize = mode === 'read' || mode === 'hear';
  const asked = pick(
    rng,
    recognize && !kinds ? (['half', 'whole', 'wider'] as const) : (['half', 'whole'] as const),
  );
  const size: Size = kinds
    ? pick(rng, ['diatonic', 'chromatic', 'whole'] as const)
    : asked === 'half'
      ? pick(rng, ['diatonic', 'chromatic'] as const)
      : asked;
  const [start, end] = pick(rng, pairs(params, clef, size));
  const data: StepData = { start, end, size, clef, kinds };
  return {
    id: `${formatPitch(start)}-${formatPitch(end)}-${clef}-${mode}`,
    generator: stepGenerator.id,
    mode,
    prompt: promptFor(data, mode),
    input: inputFor(data, mode),
    data,
  };
}

const isUp = (d: StepData) => pitchToMidi(d.end) > pitchToMidi(d.start);

/** "a whole step above E4" */
function task(d: StepData): string {
  return `${label(d.size, d.kinds)} ${isUp(d) ? 'above' : 'below'} ${formatPitch(d.start)}`;
}

function promptFor(d: StepData, mode: Mode): Question['prompt'] {
  switch (mode) {
    case 'read':
      return {
        text: 'How far apart are these two notes?',
        staff: notation(d.clef, [d.start, d.end]),
      };
    case 'hear':
      return { text: 'How far apart are the two notes you hear?', audio: audio([d.start, d.end]) };
    case 'write':
      return { text: `Write the note ${task(d)}.` };
    case 'play':
      return {
        text: `Play ${formatPitch(d.start)} and the note ${task(d)}, together or one after the other.`,
        staff: notation(d.clef, [d.start]),
      };
  }
}

function inputFor(d: StepData, mode: Mode): Question['input'] {
  if (mode === 'write')
    return {
      kind: 'staff',
      clef: d.clef,
      given: [[d.start]],
      maxColumns: 2,
      maxNotesPerColumn: 1,
    };
  if (mode === 'play') return { kind: 'notes', count: 2 };
  const sizes: Size[] = d.kinds
    ? ['diatonic', 'chromatic', 'whole']
    : ['diatonic', 'whole', 'wider'];
  return {
    kind: 'choice',
    options: sizes.map((s) => ({
      id: optionId(s, d.kinds),
      label: capitalise(label(s, d.kinds).replace(/^a /, '')),
    })),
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

function audio(pitches: readonly Pitch[]): number[][] {
  return pitches.map((p) => [pitchToMidi(p)]);
}

/** The key's everyday names: "D", or "C♯/D♭". */
function keyName(midi: number): string {
  const all = midiToPitchCandidates(midi);
  const white = all.find((p) => p.accidental === 0);
  if (white) return white.letter;
  return all
    .filter((p) => Math.abs(p.accidental) === 1)
    .sort((a, b) => b.accidental - a.accidental)
    .map(formatPitchName)
    .join('/');
}

/** "E4–F♯4: one key between them (F), so it's a whole step." */
export function explainStep(d: StepData, end = d.end): string {
  const [low, high] = [pitchToMidi(d.start), pitchToMidi(end)].sort((a, b) => a - b) as [
    number,
    number,
  ];
  const between = Array.from({ length: high - low - 1 }, (_, i) => keyName(low + 1 + i));
  const pair = `${formatPitch(d.start)}–${formatPitch(end)}`;
  if (between.length === 0) {
    const same = d.start.letter === end.letter;
    const kind = !d.kinds
      ? ''
      : same
        ? " It keeps the letter, so it's chromatic."
        : " It uses two neighbouring letters, so it's diatonic.";
    return `${pair}: no key between them, so it's a half step.${kind}`;
  }
  if (between.length === 1)
    return `${pair}: one key between them (${between.join('')}), so it's a whole step.`;
  return `${pair}: ${String(between.length)} keys between them (${between.join(', ')}), so it's wider than a whole step.`;
}

function result(
  d: StepData,
  correct: boolean,
  message: string,
  extra: { given?: Notation; confused?: string; end?: Pitch } = {},
): CheckResult {
  const notes = [d.start, extra.end ?? d.end];
  return {
    correct,
    feedback: {
      message,
      answer: notation(d.clef, notes, () => (correct ? 'correct' : 'expected')),
      ...(extra.given ? { given: extra.given } : {}),
      audio: audio(notes),
    },
    ...(correct || !extra.confused
      ? {}
      : { confusion: { topic: 'step', expected: label(d.size, d.kinds), given: extra.confused } }),
  };
}

function checkChoice(d: StepData, id: string): CheckResult {
  if (id === optionId(d.size, d.kinds)) return result(d, true, `Yes. ${explainStep(d)}`);
  const chosen = label(id === 'half' ? 'diatonic' : (id as Size), d.kinds);
  return result(d, false, `It's ${label(d.size, d.kinds)}, not ${chosen}. ${explainStep(d)}`, {
    confused: chosen,
  });
}

/** What a wrong second note makes with the start: "a half step", "wider than a whole step"… */
function sizeOf(start: Pitch, end: Pitch): string | undefined {
  const far = Math.abs(pitchToMidi(end) - pitchToMidi(start));
  if (far === 0) return undefined;
  return label(far === 1 ? 'diatonic' : far === 2 ? 'whole' : 'wider', false);
}

function checkWritten(d: StepData, columns: readonly (readonly Pitch[])[]): CheckResult {
  const notes = columns.flat();
  const [first, second] = notes;
  const start = formatPitch(d.start);
  if (!first || !samePitch(first, d.start) || notes.length !== 2 || !second)
    return result(d, false, `Keep ${start} and write one note after it: ${formatPitch(d.end)}.`, {
      given: notation(d.clef, notes, (i) =>
        i === 0 && first && samePitch(first, d.start) ? 'correct' : 'wrong',
      ),
    });
  const letters = Math.abs(staffStep(second) - staffStep(d.start));
  const rightKey = pitchToMidi(second) === pitchToMidi(d.end);
  const spelled = d.size === 'whole' || d.kinds ? letters === LETTER_STEPS[d.size] : letters <= 1;
  const correct = rightKey && spelled;
  const given = notation(d.clef, notes, (i) => (i === 0 || correct ? 'correct' : 'wrong'));
  if (correct) return result(d, true, `Yes. ${explainStep(d, second)}`, { given, end: second });
  const target = `${capitalise(task(d))} is ${formatPitch(d.end)}.`;
  if (rightKey) {
    const why =
      d.size === 'chromatic' && d.kinds
        ? 'a chromatic half step keeps the letter'
        : d.size !== 'whole' && !d.kinds
          ? 'a half step keeps the letter or goes to the next one'
          : `${label(d.size, d.kinds)} goes to the next letter`;
    return result(
      d,
      false,
      `Right key, wrong name: ${why}, so write ${formatPitch(d.end)}, not ${formatPitch(second)}.`,
      { given },
    );
  }
  if (
    pitchToMidi(second) !== pitchToMidi(d.start) &&
    pitchToMidi(second) > pitchToMidi(d.start) !== isUp(d)
  )
    return result(
      d,
      false,
      `${formatPitch(second)} is ${isUp(d) ? 'below' : 'above'} ${start}. ${target}`,
      { given },
    );
  const confused = sizeOf(d.start, second);
  // The keys may be a step apart while the letters aren't: E–G♭ skips one, C–C𝄪 keeps it.
  const far = Math.abs(pitchToMidi(second) - pitchToMidi(d.start));
  const misspelled =
    far === 0 || far > 2
      ? ''
      : letters > 1
        ? 'skips a letter'
        : far === 2 && letters === 0
          ? 'keeps the same letter'
          : '';
  const made = misspelled ? `as far as ${confused ?? ''}, but it ${misspelled}` : confused;
  return result(
    d,
    false,
    made
      ? `${start} to ${formatPitch(second)} is ${made}. ${target}`
      : `${formatPitch(second)} is the same key as ${start}. ${target}`,
    { given, ...(confused ? { confused } : {}) },
  );
}

function checkPlayed(d: StepData, midis: readonly number[]): CheckResult {
  const played = [...new Set(midis)].sort((a, b) => a - b);
  const expected = [d.start, d.end].map(pitchToMidi).sort((a, b) => a - b);
  const pitches = played.map((m) => spellLike(m, [d.start, d.end]));
  const given = notation(d.clef, pitches, (i) =>
    expected.includes(played[i] ?? -1) ? 'correct' : 'wrong',
  );
  if (played.length === 2 && played.every((m, i) => m === expected[i]))
    return result(d, true, `Yes. ${explainStep(d)}`, { given });
  const names = pitches.map(formatPitch).join(' and ');
  const target = `${capitalise(task(d))} is ${formatPitch(d.end)}. ${explainStep(d)}`;
  if (played.length !== 2)
    return result(
      d,
      false,
      `Play exactly two notes: you played ${String(played.length)}${names ? ` (${names})` : ''}. ${target}`,
      { given },
    );
  if (!played.includes(pitchToMidi(d.start)))
    return result(d, false, `Start from ${formatPitch(d.start)}: you played ${names}. ${target}`, {
      given,
    });
  const confused = sizeOf(pitches[0] as Pitch, pitches[1] as Pitch);
  // The right distance on the wrong side isn't a confusion of sizes.
  const real = confused && confused !== label(d.size, false) ? { confused } : {};
  return result(d, false, `You played ${names}, ${confused ?? 'one key'}. ${target}`, {
    given,
    ...real,
  });
}

function check(q: Question<StepData>, answer: Answer): CheckResult {
  const d = q.data;
  switch (answer.kind) {
    case 'choice':
      return checkChoice(d, answer.id);
    case 'staff':
      return checkWritten(d, answer.columns);
    case 'notes':
      return withOctaveHint(
        checkPlayed(d, answer.midis),
        [d.start, d.end].map(pitchToMidi).sort((a, b) => a - b),
        [...new Set(answer.midis)].sort((a, b) => a - b),
      );
    default:
      throw new Error(`Step questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<StepData>): Answer {
  const d = q.data;
  switch (q.input.kind) {
    case 'choice':
      return { kind: 'choice', id: optionId(d.size, d.kinds) };
    case 'staff':
      return { kind: 'staff', columns: [[d.start], [d.end]] };
    default:
      return { kind: 'notes', midis: [pitchToMidi(d.start), pitchToMidi(d.end)] };
  }
}

export const stepGenerator: Generator<StepParams, StepData> = {
  id: 'step',
  modes: ['read', 'write', 'hear', 'play'],
  parse: (params) => parseWith(stepParamsSchema, params),
  generate,
  check,
  solve,
};
