/**
 * Which rhythm did you hear? (book ch. 4, by ear.) A bar is played after a count-in bar of clicks; three
 * bars are shown as answers, the same but for one or two beats. The answer buttons are the staffs.
 */
import { z } from 'zod';
import {
  durationTicks,
  meterOf,
  onsets,
  type RhythmEvent,
  type TimeSignature,
} from '../../engine/rhythm';
import { randomInt, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Question } from '../framework/types';
import {
  cellsFor,
  describeEvents,
  levelSchema,
  randomBars,
  rhythmNotation,
  rhythmSound,
  signature,
  signaturesSchema,
  soundKey,
} from './rhythmShared';
import { parseWith } from './shared';

export const rhythmHearingParamsSchema = z.strictObject({
  signatures: signaturesSchema,
  level: levelSchema,
  bpm: z.number().int().min(40).max(200).default(72),
});

export type RhythmHearingParams = z.infer<typeof rhythmHearingParamsSchema>;

export interface RhythmHearingData {
  signature: string;
  /** The options, in order; `answer` is the index of the one played. */
  options: RhythmEvent[][];
  answer: number;
  bpm: number;
}

const LETTERS = ['A', 'B', 'C'];

/** Split a bar into beats (event indices per beat); null if a note runs across a beat. */
function beatsOfBar(events: readonly RhythmEvent[], ts: TimeSignature): RhythmEvent[][] | null {
  const beat = meterOf(ts)?.beatTicks;
  if (!beat) return null;
  const starts = onsets(events);
  const out: RhythmEvent[][] = [];
  events.forEach((e, i) => {
    const b = Math.floor((starts[i] ?? 0) / beat);
    while (out.length <= b) out.push([]);
    (out[b] as RhythmEvent[]).push(e);
  });
  return out;
}

/** The bar with one beat's rhythm swapped for another one-beat cell. */
function variant(rng: Rng, bar: readonly RhythmEvent[], ts: TimeSignature, level: 1 | 2 | 3) {
  const beats = beatsOfBar(bar, ts);
  const cells = cellsFor(ts, level).filter((c) => c.beats === 1);
  if (!beats) return null;
  // Only beats that hold whole one-beat cells can be swapped (not the inside of a half note).
  const beatTicks = meterOf(ts)?.beatTicks ?? 0;
  const whole = beats
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => b.reduce((n, e) => n + durationTicks(e.duration), 0) === beatTicks);
  if (whole.length === 0) return null;
  const { i } = whole[randomInt(rng, whole.length)] as { b: RhythmEvent[]; i: number };
  const cell = cells[randomInt(rng, cells.length)];
  if (!cell) return null;
  return beats.flatMap((b, j) => (j === i ? cell.events : b));
}

function generate(rng: Rng, params: RhythmHearingParams, mode: Mode): Question<RhythmHearingData> {
  const text = params.signatures[randomInt(rng, params.signatures.length)] as string;
  const ts = signature(text);
  for (let attempt = 0; attempt < 100; attempt++) {
    const bar = randomBars(rng, ts, params.level);
    const options = [bar];
    for (let tries = 0; tries < 40 && options.length < 3; tries++) {
      const v = variant(rng, options[randomInt(rng, options.length)] ?? bar, ts, params.level);
      if (v && !v[0]?.rest && !options.some((o) => soundKey(o) === soundKey(v))) options.push(v);
    }
    if (options.length < 3) continue;
    const order = shuffle(rng, [0, 1, 2]);
    const shuffled = order.map((k) => options[k] as RhythmEvent[]);
    const data: RhythmHearingData = {
      signature: text,
      options: shuffled,
      answer: order.indexOf(0),
      bpm: params.bpm,
    };
    return {
      id: `${text}-${shuffled.map(soundKey).join('|')}-${mode}`,
      generator: rhythmHearingGenerator.id,
      mode,
      prompt: {
        text: 'After a bar of clicks, a rhythm plays. Which one is it?',
        timed: rhythmSound(bar, ts, params.bpm),
      },
      input: {
        kind: 'choice',
        options: shuffled.map((o, i) => ({
          id: String(i),
          label: LETTERS[i] ?? String(i),
          longLabel: `${LETTERS[i] ?? String(i)}: ${describeEvents(o)}`,
          key: (LETTERS[i] ?? '').toLowerCase(),
          staff: rhythmNotation(o, ts),
        })),
      },
      data,
    };
  }
  throw new Error(`No rhythm options found for ${text}`);
}

/** Where the played rhythm and the chosen one first differ, as a beat number. */
function firstDifference(
  a: readonly RhythmEvent[],
  b: readonly RhythmEvent[],
  ts: TimeSignature,
): number {
  const beat = meterOf(ts)?.beatTicks ?? 1;
  const sa = new Set(onsets(a).filter((_, i) => !a[i]?.rest));
  const sb = new Set(onsets(b).filter((_, i) => !b[i]?.rest));
  const diff = [...sa, ...sb].filter((t) => sa.has(t) !== sb.has(t)).sort((x, y) => x - y);
  return Math.floor((diff[0] ?? 0) / beat) + 1;
}

function check(q: Question<RhythmHearingData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') {
    throw new Error(`Rhythm hearing questions don't take ${answer.kind} answers`);
  }
  const d = q.data;
  const ts = signature(d.signature);
  const played = d.options[d.answer] as RhythmEvent[];
  const letter = LETTERS[d.answer] ?? '';
  const chosen = d.options[Number(answer.id)];
  const correct = Number(answer.id) === d.answer;
  const message = correct
    ? `Yes, ${letter}: ${describeEvents(played)}.`
    : `It was ${letter}, not ${LETTERS[Number(answer.id)] ?? answer.id}. They differ on beat ${String(
        chosen ? firstDifference(played, chosen, ts) : 1,
      )}: listen to that beat again and count the notes in it. ${letter} is ${describeEvents(played)}.`;
  return {
    correct,
    feedback: {
      message,
      answer: rhythmNotation(played, ts, { mark: correct ? 'correct' : 'expected' }),
      audio: [],
      timed: rhythmSound(played, ts, d.bpm),
    },
  };
}

function solve(q: Question<RhythmHearingData>): Answer {
  return { kind: 'choice', id: String(q.data.answer) };
}

export const rhythmHearingGenerator: Generator<RhythmHearingParams, RhythmHearingData> = {
  id: 'rhythmHearing',
  modes: ['hear'],
  parse: (params) => parseWith(rhythmHearingParamsSchema, params),
  generate,
  check,
  solve,
};
