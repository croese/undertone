/**
 * Tapping rhythms (book ch. 4; PLAN §7.7, M5b): tap on Space or any piano key after a count-in bar.
 * - `play`: tap what you see (rhythm sight-reading): the rhythm is shown, not played.
 * - `hear`: tap it back: the rhythm is played (count-in first), then tapped from memory; the staff shows
 *   only in the feedback.
 *
 * Grading is the engine's `gradeTaps` (DECISIONS.md "M5 decisions": tempo-relative, every note within an
 * eighth of a beat, no extra taps). Times here are seconds from the rhythm's first beat; the UI takes the
 * calibrated latency off before answering.
 */
import { z } from 'zod';
import {
  barTicks,
  eventsTicks,
  meterOf,
  type RhythmEvent,
  secondsPerTick,
  soundingNotes,
  type TimeSignature,
} from '../../engine/rhythm';
import { rhythmPlayback } from '../../engine/rhythmPlayback';
import { gradeTaps, type TapGrade, tapWindow } from '../../engine/tapTiming';
import { randomInt, type Rng } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Question } from '../framework/types';
import {
  atPosition,
  levelSchema,
  positionText,
  randomBars,
  rhythmNotation,
  rhythmSound,
  signature,
  signaturesSchema,
  soundKey,
} from './rhythmShared';
import { capitalise, parseWith } from './shared';

export const rhythmTapParamsSchema = z.strictObject({
  signatures: signaturesSchema,
  level: levelSchema,
  bars: z.union([z.literal(1), z.literal(2)]).default(1),
  bpm: z.number().int().min(40).max(200).default(80),
  /** Keep clicking on the beats while you tap; off: the count-in bar only. */
  clicks: z.boolean().default(true),
});

export type RhythmTapParams = z.infer<typeof rhythmTapParamsSchema>;

export interface RhythmTapData {
  signature: string;
  rhythm: RhythmEvent[];
  bpm: number;
  clicks: boolean;
}

function tapTimes(d: RhythmTapData): { onsets: number[]; ts: TimeSignature; beat: number } {
  const ts = signature(d.signature);
  const spt = secondsPerTick(ts, d.bpm);
  return {
    ts,
    onsets: soundingNotes(d.rhythm, ts).map((n) => n.start * spt),
    beat: 60 / d.bpm,
  };
}

function generate(rng: Rng, params: RhythmTapParams, mode: Mode): Question<RhythmTapData> {
  const text = params.signatures[randomInt(rng, params.signatures.length)] as string;
  const ts = signature(text);
  const rhythm = randomBars(rng, ts, params.level, params.bars);
  const data: RhythmTapData = { signature: text, rhythm, bpm: params.bpm, clicks: params.clicks };
  const playback = rhythmPlayback(rhythm, ts, params.bpm, { clicks: params.clicks });
  const beat = 60 / params.bpm;
  const clicksWord = params.clicks ? 'with the clicks' : 'after the count-in bar';
  return {
    id: `${text}-${soundKey(rhythm)}-${String(params.bpm)}-${mode}`,
    generator: rhythmTapGenerator.id,
    mode,
    prompt:
      mode === 'hear'
        ? {
            text: `Listen, then tap the rhythm back ${clicksWord}.`,
            timed: rhythmSound(rhythm, ts, params.bpm),
          }
        : { text: `Tap this rhythm ${clicksWord}.`, staff: rhythmNotation(rhythm, ts) },
    input: {
      kind: 'taps',
      clicks: playback.clicks,
      countIn: playback.offset,
      length: playback.seconds - playback.offset + tapWindow(beat),
      notes: soundingNotes(rhythm, ts).length,
      beatSeconds: beat,
    },
    data,
  };
}

const ms = (seconds: number) => `${String(Math.round(Math.abs(seconds) * 1000))} ms`;

type Problem = 'late' | 'early' | 'missed' | 'extra';

/** What went wrong, note by note: a missed note with a stray tap near it was tapped early or late. */
function problems(
  grade: TapGrade,
  d: RhythmTapData,
): { text: string; kind: Problem; at: number }[] {
  const { ts, beat } = tapTimes(d);
  const spt = secondsPerTick(ts, d.bpm);
  const multiBar = eventsTicks(d.rhythm, ts) > barTicks(ts);
  const where = (seconds: number) => positionText(Math.round(seconds / spt), ts, multiBar);
  const unused = new Set(grade.extra);
  const out: { text: string; kind: Problem; at: number }[] = [];
  for (const m of grade.matches) {
    if (m.tap !== null) continue;
    // The nearest stray tap within half a beat explains the miss.
    const near = [...unused]
      .filter((t) => Math.abs(t - m.onset) < beat / 2)
      .sort((a, b) => Math.abs(a - m.onset) - Math.abs(b - m.onset))[0];
    if (near === undefined) {
      out.push({ text: `${where(m.onset)}: no tap`, kind: 'missed', at: m.onset });
      continue;
    }
    unused.delete(near);
    const kind = near > m.onset ? 'late' : 'early';
    out.push({ text: `${where(m.onset)}: ${ms(near - m.onset)} ${kind}`, kind, at: m.onset });
  }
  for (const t of unused) {
    const at = Math.max(0, t);
    out.push({
      text: `an extra tap ${atPosition(Math.round(at / spt), ts, multiBar)}`,
      kind: 'extra',
      at,
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

function check(q: Question<RhythmTapData>, answer: Answer): CheckResult {
  if (answer.kind !== 'taps') {
    throw new Error(`Tapping questions don't take ${answer.kind} answers`);
  }
  const d = q.data;
  const { onsets, ts, beat } = tapTimes(d);
  const grade = gradeTaps(onsets, answer.times, beat);
  const window = `${ms(grade.window)} (an eighth of a beat)`;
  const hits = grade.matches.filter((m) => m.tap !== null).length;
  const tendency =
    grade.meanError === null || Math.abs(grade.meanError) < 0.01
      ? ''
      : ` On average you were ${ms(grade.meanError)} ${grade.meanError > 0 ? 'late' : 'early'}.`;
  let message: string;
  let confusion: CheckResult['confusion'];
  if (grade.correct) {
    message = `In time: every note within ${window}.${tendency}`;
  } else {
    const list = problems(grade, d);
    const shown = list.slice(0, 3).map((p) => p.text);
    if (list.length > 3) shown.push(`${String(list.length - 3)} more`);
    const counts = new Map<Problem, number>();
    for (const p of list) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
    const main = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'missed';
    const late = main === 'late' || main === 'early';
    const tip =
      answer.times.length === 0
        ? ' No taps arrived: tap Space or any piano key after the count-in.'
        : late
          ? ` A tap counts within ${window} of its note.${tendency} If your taps are always off the same way, calibrate tap timing in Settings.`
          : ` A tap counts within ${window} of its note. Tap once for each note, and not for rests or the second note of a tie.`;
    message = `${String(hits)} of ${String(onsets.length)} notes in time. ${capitalise(shown.join('; '))}.${tip}`;
    confusion = { topic: 'tapping', expected: 'in time', given: main };
  }
  return {
    correct: grade.correct,
    feedback: {
      message,
      answer: rhythmNotation(d.rhythm, ts, { mark: grade.correct ? 'correct' : 'expected' }),
      audio: [],
      timed: rhythmSound(d.rhythm, ts, d.bpm),
      taps: {
        notes: grade.matches.map((m) => ({ onset: m.onset, tap: m.tap })),
        extra: grade.extra,
        window: grade.window,
        beatSeconds: beat,
        beatsPerBar: meterOf(ts)?.beatsPerBar ?? ts.beats,
        seconds: eventsTicks(d.rhythm, ts) * secondsPerTick(ts, d.bpm),
      },
    },
    ...(confusion ? { confusion } : {}),
  };
}

function solve(q: Question<RhythmTapData>): Answer {
  return { kind: 'taps', times: tapTimes(q.data).onsets };
}

export const rhythmTapGenerator: Generator<RhythmTapParams, RhythmTapData> = {
  id: 'rhythmTap',
  modes: ['play', 'hear'],
  parse: (params) => parseWith(rhythmTapParamsSchema, params),
  generate,
  check,
  solve,
  placement: false,
};
