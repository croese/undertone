/**
 * Meter and time signatures (book ch. 4.1 and 4.4).
 * - read, ask `meter`: a bar with its time signature; name the meter (simple or compound; duple, triple or
 *   quadruple).
 * - read, ask `signature`: two bars without the time signature; the bar lines and beams give it away.
 *   Time signatures that would look the same (2/2 and 4/4 without eighths) aren't offered together.
 * - hear: two bars played with a low note on each downbeat; name the meter.
 */
import { z } from 'zod';
import {
  barTicks,
  beamGroups,
  durationName,
  type Meter,
  meterName,
  meterOf,
  type RhythmEvent,
  type TimeSignature,
} from '../../engine/rhythm';
import { pick, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Question } from '../framework/types';
import { confusedPair } from '../framework/types';
import {
  levelSchema,
  randomBars,
  rhythmNotation,
  rhythmSound,
  signature,
  signaturesSchema,
} from './rhythmShared';
import { capitalise, parseWith, withArticle } from './shared';

const METERS = [
  'simple duple',
  'simple triple',
  'simple quadruple',
  'compound duple',
  'compound triple',
  'compound quadruple',
] as const;
type MeterLabel = (typeof METERS)[number];

export const meterParamsSchema = z.strictObject({
  signatures: signaturesSchema.refine((s) => s.length >= 2, 'Give at least two time signatures'),
  ask: z
    .array(z.enum(['meter', 'signature']))
    .min(1)
    .default(['meter']),
  level: levelSchema,
  bpm: z.number().int().min(40).max(200).default(72),
});

export type MeterParams = z.infer<typeof meterParamsSchema>;

export interface MeterData {
  ask: 'meter' | 'signature';
  signature: string;
  rhythm: RhythmEvent[];
  bpm: number;
  /** Option ids: meter labels or time signatures. */
  choices: string[];
}

function meterOfText(text: string): Meter {
  const meter = meterOf(signature(text));
  if (!meter) throw new Error(`No meter for ${text}`);
  return meter;
}

function labelOf(text: string): MeterLabel {
  return meterName(meterOfText(text)) as MeterLabel;
}

/** Same bar length and the same beams: the two would be drawn alike. */
function looksLike(rhythm: readonly RhythmEvent[], a: TimeSignature, b: TimeSignature): boolean {
  return (
    barTicks(a) === barTicks(b) &&
    JSON.stringify(beamGroups(rhythm, a)) === JSON.stringify(beamGroups(rhythm, b))
  );
}

function generate(rng: Rng, params: MeterParams, mode: Mode): Question<MeterData> {
  const ask = mode === 'hear' ? 'meter' : pick(rng, params.ask);
  const text = pick(rng, params.signatures);
  const ts = signature(text);
  const rhythm = randomBars(rng, ts, params.level, ask === 'meter' && mode === 'read' ? 1 : 2);
  const choices =
    ask === 'meter'
      ? METERS.filter((m) => params.signatures.some((s) => labelOf(s) === m))
      : params.signatures.filter((s) => s === text || !looksLike(rhythm, ts, signature(s)));
  const data: MeterData = { ask, signature: text, rhythm, bpm: params.bpm, choices };
  const prompt =
    mode === 'hear'
      ? {
          text: 'Listen for the beat and how it divides. Which meter is this?',
          timed: rhythmSound(rhythm, ts, params.bpm, { downbeats: true }),
        }
      : ask === 'meter'
        ? {
            text: `Which meter does ${text} show?`,
            staff: rhythmNotation(rhythm, ts),
          }
        : {
            text: 'Which time signature fits these two bars?',
            staff: rhythmNotation(rhythm, ts, { hideTimeSignature: true }),
          };
  return {
    id: `${ask}-${text}-${rhythm.map((e) => e.duration.value).join('')}-${mode}`,
    generator: meterGenerator.id,
    mode,
    prompt,
    input: {
      kind: 'choice',
      options: choices.map((c) => ({ id: c, label: ask === 'meter' ? capitalise(c) : c })),
    },
    data,
  };
}

/** Why `text` is its meter: "6/8: 6 on top means compound; 6 ÷ 3 = 2 beats of a dotted quarter note." */
function why(text: string): string {
  const ts = signature(text);
  const m = meterOfText(text);
  const beat = durationName(m.beat);
  if (m.kind === 'simple') {
    return `${text} has ${String(ts.beats)} on top, so it's simple: ${String(m.beatsPerBar)} beats a bar (${m.grouping}), each ${withArticle(beat)} that divides in two.`;
  }
  return `${text} has ${String(ts.beats)} on top, so it's compound: ${String(ts.beats)} ÷ 3 = ${String(m.beatsPerBar)} beats a bar (${m.grouping}), each ${withArticle(beat)} that divides in three.`;
}

/** What to listen or look for between the meter given and the right one. */
function tip(
  want: Pick<Meter, 'kind'>,
  given: Pick<Meter, 'kind'> | undefined,
  mode: Mode,
): string {
  if (!given) return '';
  if (want.kind !== given.kind) {
    return mode === 'hear'
      ? ' Count the notes between beats: twos make a simple meter, threes a compound one.'
      : ' Look at how the eighths are beamed: in twos (simple) or in threes (compound).';
  }
  return mode === 'hear'
    ? ' Count the beats from one low note to the next.'
    : ' Count the beats between bar lines.';
}

function signatureWhy(d: MeterData): string {
  const ts = signature(d.signature);
  const m = meterOfText(d.signature);
  const beamed = beamGroups(d.rhythm, ts).length > 0;
  const beams = beamed
    ? `, beamed in ${m.kind === 'compound' ? 'threes' : 'twos'} by the ${durationName(m.beat)} beat`
    : '';
  return `Each bar holds ${String(ts.beats)} ${UNIT_NAMES[ts.unit] ?? 'notes'}${beams}. ${why(d.signature)}`;
}

const UNIT_NAMES: Record<number, string> = {
  2: 'half notes',
  4: 'quarter notes',
  8: 'eighth notes',
  16: '16th notes',
};

function result(
  q: Question<MeterData>,
  correct: boolean,
  message: string,
  given?: string,
): CheckResult {
  const d = q.data;
  const ts = signature(d.signature);
  const expected = d.ask === 'meter' ? labelOf(d.signature) : d.signature;
  return {
    correct,
    feedback: {
      message,
      answer: rhythmNotation(d.rhythm, ts, { mark: correct ? 'correct' : 'expected' }),
      audio: [],
      timed: rhythmSound(d.rhythm, ts, d.bpm),
    },
    ...(correct || given === undefined
      ? {}
      : {
          confusion: {
            topic: d.ask === 'meter' ? 'meter' : 'timeSignature',
            expected,
            given,
          },
        }),
  };
}

function check(q: Question<MeterData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice')
    throw new Error(`Meter questions don't take ${answer.kind} answers`);
  const d = q.data;
  const want = meterOfText(d.signature);
  if (d.ask === 'meter') {
    const label = labelOf(d.signature);
    if (answer.id === label) return result(q, true, `Yes, ${label}. ${why(d.signature)}`);
    const givenMeter = METERS.includes(answer.id as MeterLabel)
      ? { kind: answer.id.startsWith('simple') ? ('simple' as const) : ('compound' as const) }
      : undefined;
    return result(
      q,
      false,
      `It's ${label}, not ${answer.id}. ${why(d.signature)}${tip(want, givenMeter, q.mode)}`,
      answer.id,
    );
  }
  if (answer.id === d.signature) return result(q, true, `Yes, ${d.signature}. ${signatureWhy(d)}`);
  const other = d.choices.includes(answer.id) ? meterOf(signature(answer.id)) : null;
  return result(
    q,
    false,
    `It's ${d.signature}, not ${answer.id}. ${signatureWhy(d)}${tip(want, other ?? undefined, 'read')}`,
    answer.id,
  );
}

function solve(q: Question<MeterData>): Answer {
  return {
    kind: 'choice',
    id: q.data.ask === 'meter' ? labelOf(q.data.signature) : q.data.signature,
  };
}

export const meterGenerator: Generator<MeterParams, MeterData> = {
  id: 'meter',
  modes: ['read', 'hear'],
  parse: (params) => parseWith(meterParamsSchema, params),
  focus: (params, c) => {
    if (c.topic === 'timeSignature') {
      const pair = confusedPair(
        params.signatures.find((s) => s === c.expected),
        params.signatures.find((s) => s === c.given),
      );
      return pair ? { ...params, signatures: pair, ask: ['signature'] } : null;
    }
    if (c.topic !== 'meter') return null;
    const want = params.signatures.filter((s) => labelOf(s) === c.expected);
    const given = params.signatures.filter((s) => labelOf(s) === c.given);
    if (want.length === 0 || given.length === 0 || c.expected === c.given) return null;
    return { ...params, signatures: [...want, ...given], ask: ['meter'] };
  },
  generate,
  check,
  solve,
};
