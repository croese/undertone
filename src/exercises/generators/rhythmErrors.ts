/**
 * Common rhythmic notation errors (book ch. 4.6), read from the staff: a bar that is written correctly, or
 * has one of these problems:
 * - `tooLong` / `tooShort`: the notes don't add up to the time signature;
 * - `beam`: a beam joins notes from different beats, so the beat can't be seen;
 * - `hiddenBeat`: a note starting off the beat runs over the middle of a quadruple bar, or over any beat
 *   of a compound bar; it should be two tied notes.
 * The engine's `notationIssues` decides what's wrong, so the answer always matches the checker.
 */
import { z } from 'zod';
import {
  barTicks,
  beamGroups,
  beatTicksOf,
  type Duration,
  durationName,
  durationTicks,
  eventsTicks,
  isAcceptedBeamGroup,
  meterOf,
  type NotationIssue,
  notationIssues,
  NOTE_VALUES,
  onsets,
  type RhythmEvent,
  singleValue,
  type TimeSignature,
  tupletGroups,
  valueTicks,
} from '../../engine/rhythm';
import { pick, randomInt, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  NotationMark,
  Question,
} from '../framework/types';
import { formatBeats } from './noteValue';
import { withArticle } from './shared';
import {
  cellEvents,
  levelSchema,
  randomBars,
  randomBeats,
  rhythmNotation,
  rhythmSound,
  signature,
  signaturesSchema,
} from './rhythmShared';
import { parseWith } from './shared';

const ERRORS = ['tooLong', 'tooShort', 'beam', 'hiddenBeat'] as const;
type ErrorKind = (typeof ERRORS)[number];
type Outcome = 'correct' | ErrorKind;

const LABELS: Record<Outcome, string> = {
  correct: 'Written correctly',
  tooLong: 'Too many beats',
  tooShort: 'Too few beats',
  beam: 'A beam hides the beat',
  hiddenBeat: 'A note hides a beat',
};

export const rhythmErrorsParamsSchema = z.strictObject({
  signatures: signaturesSchema,
  errors: z.array(z.enum(ERRORS)).min(1),
  /** Offer "Written correctly" too (a targeted drill on two errors leaves it out). */
  includeCorrect: z.boolean().default(true),
  level: levelSchema,
  bpm: z.number().int().min(40).max(200).default(80),
});

export type RhythmErrorsParams = z.infer<typeof rhythmErrorsParamsSchema>;

export interface RhythmErrorsData {
  outcome: Outcome;
  signature: string;
  rhythm: RhythmEvent[];
  /** Beams as written (only when they're wrong). */
  beams?: number[][];
  /** The problem notes. */
  marked: number[];
  /** The bar written correctly, when there's a simple fix. */
  fixed?: { rhythm: RhythmEvent[] };
  bpm: number;
  choices: Outcome[];
}

/** The bar's main problem, by the engine's checks. */
export function classify(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  beams?: number[][],
): { outcome: Outcome; issue?: NotationIssue } {
  const issues = notationIssues(events, ts, { bars: 1, ...(beams ? { beams } : {}) });
  for (const kind of ['tooLong', 'tooShort', 'beamAcrossBeat', 'hiddenBeat'] as const) {
    const issue = issues.find((i) => i.kind === kind);
    if (issue) {
      const outcome = kind === 'beamAcrossBeat' ? 'beam' : kind;
      return { outcome, issue };
    }
  }
  return { outcome: issues.length > 0 ? 'tooLong' : 'correct' };
}

/** Can a time signature show a hidden beat? Only quadruple simple meters and compound meters. */
export function canHide(ts: TimeSignature): boolean {
  const m = meterOf(ts);
  return m?.kind === 'compound' || m?.grouping === 'quadruple';
}

/** Lengthen (+1) or shorten (-1) one plain note by a dot or a value. */
function changeLength(rng: Rng, events: RhythmEvent[], dir: 1 | -1): RhythmEvent[] | null {
  const candidates = events
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => !e.duration.tuplet && !e.tie);
  if (candidates.length === 0) return null;
  const { e, i } = pick(rng, candidates);
  let duration: Duration;
  if (dir === 1) {
    duration =
      e.duration.dots === 0 && rng.next() < 0.6
        ? { ...e.duration, dots: 1 }
        : { ...e.duration, value: longer(e.duration.value) };
  } else if (e.duration.dots > 0) {
    duration = { ...e.duration, dots: 0 };
  } else if (events.length > 2 && rng.next() < 0.4) {
    return events.filter((_, j) => j !== i);
  } else {
    duration = { ...e.duration, value: shorter(e.duration.value) };
  }
  return events.map((x, j) => (j === i ? { ...x, duration } : x));
}

function longer(v: Duration['value']): Duration['value'] {
  return NOTE_VALUES[Math.max(0, NOTE_VALUES.indexOf(v) - 1)] ?? v;
}
function shorter(v: Duration['value']): Duration['value'] {
  return NOTE_VALUES[Math.min(NOTE_VALUES.length - 1, NOTE_VALUES.indexOf(v) + 1)] ?? v;
}

/**
 * Beam part of the bar wrongly: pick a run of consecutive beamable notes that no convention would beam
 * together (`isAcceptedBeamGroup`: across the middle of 4/4, a compound beat beamed in twos, a simple
 * meter beamed in threes…), and beam the rest by the beat. Merging whole beats isn't planted, since four
 * eighths in 2/4 or half-bar beaming in 4/4 are standard engraving.
 */
function wrongBeams(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  rng: Rng,
): number[][] | null {
  const beat = beatTicksOf(ts);
  const starts = onsets(events);
  const tuplets = tupletGroups(events);
  // Notes the engine could beam: eighths and shorter, not rests or tuplets, not over a beat.
  const beamable = events.map((e, i) => {
    const start = starts[i] ?? 0;
    const end = start + durationTicks(e.duration);
    return (
      !e.rest &&
      !tuplets.some((g) => i >= g.start && i <= g.end) &&
      valueTicks(e.duration.value) <= valueTicks('8') &&
      Math.floor(start / beat) === Math.floor((end - 1) / beat)
    );
  });
  const candidates: number[][] = [];
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length && beamable[i] && beamable[j]; j++) {
      const group = Array.from({ length: j - i + 1 }, (_, k) => i + k);
      if (!isAcceptedBeamGroup(events, group, ts)) candidates.push(group);
    }
  }
  if (candidates.length === 0) return null;
  const wrong = pick(rng, candidates);
  const rest = beamGroups(events, ts)
    .map((g) => g.filter((i) => !wrong.includes(i)))
    .filter((g) => g.length > 1);
  return [...rest, wrong].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
}

/** Off-beat patterns that run over a beat the reader needs to see, with how many beats they fill. */
const HIDDEN_SIMPLE = [
  { text: 'q. h 8', beats: 4 },
  { text: '8 h. 8', beats: 4 },
  { text: 'q 8 h 8', beats: 4 },
  { text: 'q 8 q 8 q', beats: 4 },
];
const HIDDEN_COMPOUND = [
  { text: 'q q q', beats: 2 },
  { text: '8 q. q', beats: 2 },
  { text: 'q h 8', beats: 2 },
];

export function hiddenBeatBar(rng: Rng, ts: TimeSignature, level: 1 | 2 | 3): RhythmEvent[] {
  const meter = meterOf(ts);
  const beatsPerBar = meter?.beatsPerBar ?? 4;
  const pool = (meter?.kind === 'compound' ? HIDDEN_COMPOUND : HIDDEN_SIMPLE).filter(
    (t) => t.beats <= beatsPerBar,
  );
  const t = pick(rng, pool);
  const before = randomInt(rng, beatsPerBar - t.beats + 1);
  return [
    ...randomBeats(rng, ts, level, before),
    ...cellEvents(t.text, ts),
    ...randomBeats(rng, ts, level, beatsPerBar - t.beats - before),
  ];
}

/** Split note `index` at the first hidden beat into two tied notes, if both halves are single values. */
export function splitAtBeat(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  index: number,
  beat: number,
): RhythmEvent[] | null {
  const meter = meterOf(ts);
  const e = events[index];
  if (!meter || !e) return null;
  const start = onsets(events)[index] ?? 0;
  const at = (beat - 1) * meter.beatTicks;
  const first = singleValue(at - start);
  const second = singleValue(start + durationTicks(e.duration) - at);
  if (!first || !second) return null;
  return [
    ...events.slice(0, index),
    { duration: first, tie: true },
    { duration: second, ...(e.tie ? { tie: true } : {}) },
    ...events.slice(index + 1),
  ];
}

function build(
  rng: Rng,
  outcome: Outcome,
  ts: TimeSignature,
  level: 1 | 2 | 3,
): Omit<RhythmErrorsData, 'signature' | 'bpm' | 'choices'> | null {
  const bar = randomBars(rng, ts, level);
  switch (outcome) {
    case 'correct':
      return { outcome, rhythm: bar, marked: [] };
    case 'tooLong':
    case 'tooShort': {
      const rhythm = changeLength(rng, bar, outcome === 'tooLong' ? 1 : -1);
      if (!rhythm || classify(rhythm, ts).outcome !== outcome) return null;
      return { outcome, rhythm, marked: [] };
    }
    case 'beam': {
      const beams = wrongBeams(bar, ts, rng);
      if (!beams || classify(bar, ts, beams).outcome !== 'beam') return null;
      const issue = notationIssues(bar, ts, { bars: 1, beams }).find(
        (i) => i.kind === 'beamAcrossBeat',
      );
      return {
        outcome,
        rhythm: bar,
        beams,
        marked: issue?.kind === 'beamAcrossBeat' ? issue.group : [],
        fixed: { rhythm: bar },
      };
    }
    case 'hiddenBeat': {
      if (!canHide(ts)) return null;
      const rhythm = hiddenBeatBar(rng, ts, level);
      const { outcome: got, issue } = classify(rhythm, ts);
      if (got !== 'hiddenBeat' || issue?.kind !== 'hiddenBeat') return null;
      const fixed = splitAtBeat(rhythm, ts, issue.index, issue.beat);
      return {
        outcome,
        rhythm,
        marked: [issue.index],
        ...(fixed ? { fixed: { rhythm: fixed } } : {}),
      };
    }
  }
}

function generate(rng: Rng, params: RhythmErrorsParams, mode: Mode): Question<RhythmErrorsData> {
  const choices: Outcome[] = [
    ...(params.includeCorrect || params.errors.length < 2 ? (['correct'] as const) : []),
    ...ERRORS.filter((e) => params.errors.includes(e)),
  ];
  let found: Omit<RhythmErrorsData, 'bpm' | 'choices'> | null = null;
  // Keep the outcome for a run of attempts (some bars can't take a planted error), so retries don't
  // tilt the mix towards the outcomes that are easy to build.
  let outcome: Outcome = pick(rng, choices);
  for (let attempt = 0; attempt < 100 && !found; attempt++) {
    if (attempt > 0 && attempt % 20 === 0) outcome = pick(rng, choices);
    const pool =
      outcome === 'hiddenBeat'
        ? params.signatures.filter((s) => canHide(signature(s)))
        : params.signatures;
    if (pool.length === 0) continue;
    const text = pick(rng, pool);
    const built = build(rng, outcome, signature(text), params.level);
    if (built) found = { ...built, signature: text };
  }
  if (!found) {
    const text = pick(rng, params.signatures);
    found = {
      outcome: 'correct',
      signature: text,
      rhythm: randomBars(rng, signature(text), 1),
      marked: [],
    };
  }
  const data: RhythmErrorsData = { ...found, bpm: params.bpm, choices };
  const ts = signature(data.signature);
  return {
    id: `${data.outcome}-${data.signature}-${data.rhythm.map((e) => e.duration.value).join('')}-${mode}`,
    generator: rhythmErrorsGenerator.id,
    mode,
    prompt: {
      text: `Is this bar of ${data.signature} written correctly?`,
      staff: rhythmNotation(data.rhythm, ts, data.beams ? { beams: data.beams } : {}),
    },
    input: {
      kind: 'choice',
      options: choices.map((c) => ({ id: c, label: LABELS[c] })),
    },
    data,
  };
}

function explain(d: RhythmErrorsData): string {
  const ts = signature(d.signature);
  const meter = meterOf(ts);
  const beatTicks = meter?.beatTicks ?? barTicks(ts) / ts.beats;
  const beatName = meter ? durationName(meter.beat) : 'beat';
  const bar = barTicks(ts) / beatTicks;
  switch (d.outcome) {
    case 'correct':
      return `It adds up to the ${formatBeats(bar)} ${beatName.replaceAll(' ', '-')} beats of ${d.signature}, the beams show each beat, and no note hides a beat.`;
    case 'tooLong':
    case 'tooShort': {
      const total = eventsTicks(d.rhythm) / beatTicks;
      return `The notes add up to ${formatBeats(total)} ${beatName.replaceAll(' ', '-')} beats, but a bar of ${d.signature} holds ${formatBeats(bar)}.`;
    }
    case 'beam': {
      const beat = beamedBeat(d, beatTicks);
      const middle = meter?.grouping === 'quadruple' && beat === '3';
      return middle
        ? `A beam runs across the middle of the bar, so the reader can't see where beat 3 starts. In ${d.signature}, beam by the beat (${withArticle(beatName)}), or at most by half bar.`
        : `A beam joins notes from different beats, so the reader can't see where beat ${beat} starts. In ${d.signature}, beam by the beat: ${withArticle(beatName)}.`;
    }
    case 'hiddenBeat': {
      const issue = classify(d.rhythm, ts).issue;
      const beat = issue?.kind === 'hiddenBeat' ? issue.beat : 0;
      const why =
        meter?.kind === 'compound'
          ? 'in a compound meter every beat should be visible'
          : 'the middle of a quadruple bar should be visible';
      return `The marked note starts off the beat and runs over beat ${String(beat)}: ${why}. Write it as two tied notes, split at the beat${d.fixed ? ', as below' : ''}.`;
    }
  }
}

function beamedBeat(d: RhythmErrorsData, beatTicks: number): string {
  const starts = onsets(d.rhythm);
  const beats = d.marked.map((i) => Math.floor((starts[i] ?? 0) / beatTicks) + 1);
  return String(Math.max(...beats, 1));
}

/** A pointer when the answer given was a different problem. */
function tip(want: Outcome, given: Outcome): string {
  if (want === 'correct') {
    return ' Check three things: the notes add up to the bar, beams group by the beat, and no off-beat note hides a beat.';
  }
  if (given === 'correct')
    return ' Count the beats first, then look at the beams and the off-beat notes.';
  return '';
}

function marks(d: RhythmErrorsData, mark: NotationMark): Map<number, NotationMark> {
  return new Map(d.marked.map((i) => [i, mark]));
}

function check(q: Question<RhythmErrorsData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') {
    throw new Error(`Notation error questions don't take ${answer.kind} answers`);
  }
  const d = q.data;
  const ts = signature(d.signature);
  const correct = answer.id === d.outcome;
  const given = (d.choices as string[]).includes(answer.id) ? (answer.id as Outcome) : undefined;
  const message = correct
    ? `Yes: ${LABELS[d.outcome].toLowerCase()}. ${explain(d)}`
    : `It's “${LABELS[d.outcome]}”, not “${given ? LABELS[given] : answer.id}”. ${explain(d)}${given ? tip(d.outcome, given) : ''}`;
  const shown = rhythmNotation(d.rhythm, ts, {
    marks: marks(d, 'wrong'),
    ...(d.beams ? { beams: d.beams } : {}),
  });
  const answerStaff = d.fixed
    ? rhythmNotation(d.fixed.rhythm, ts, { mark: 'expected' })
    : d.outcome === 'correct'
      ? rhythmNotation(d.rhythm, ts, { mark: correct ? 'correct' : 'expected' })
      : shown;
  return {
    correct,
    feedback: {
      message,
      answer: answerStaff,
      audio: [],
      timed: rhythmSound(d.fixed?.rhythm ?? d.rhythm, ts, d.bpm),
    },
    ...(correct || !given
      ? {}
      : {
          confusion: {
            topic: 'rhythmNotation',
            expected: LABELS[d.outcome],
            given: LABELS[given],
          },
        }),
  };
}

function solve(q: Question<RhythmErrorsData>): Answer {
  return { kind: 'choice', id: q.data.outcome };
}

export const rhythmErrorsGenerator: Generator<RhythmErrorsParams, RhythmErrorsData> = {
  id: 'rhythmErrors',
  modes: ['read'],
  parse: (params) => parseWith(rhythmErrorsParamsSchema, params),
  focus: (params, c) => {
    if (c.topic !== 'rhythmNotation') return null;
    const errors = ERRORS.filter((e) => LABELS[e] === c.expected || LABELS[e] === c.given);
    if (errors.length === 0 || c.expected === c.given) return null;
    return { ...params, errors, includeCorrect: errors.length < 2 };
  },
  generate,
  check,
  solve,
};
