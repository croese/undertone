/**
 * Writing rhythms on a one-line staff (book ch. 4; M5b, DECISIONS.md "M5b decisions"), with StaffEntry's
 * rhythm mode:
 * - `write`, task `complete`: finish a bar whose last beats are missing. Any well-written ending counts.
 * - `write`, task `rewrite`: a rhythm written unclearly (a note hiding a beat, §4.6, or running over a bar
 *   line) is rewritten to sound the same and read clearly.
 * - `hear` (rhythmic dictation, PLAN §7.7): write the rhythm you hear. Right when every note starts in the
 *   right place and the rhythm is written correctly; lengths (a note vs. a shorter note and a rest) are
 *   mentioned but not marked wrong, since piano notes fade.
 * "Written correctly" is the engine's `notationIssues`, the same check the notation-error drill uses.
 */
import { z } from 'zod';
import {
  barTicks,
  bars as barsOf,
  beatTicksOf,
  durationTicks,
  formatRhythm,
  lengthAt,
  meterOf,
  type NotationIssue,
  notationIssues,
  onsets,
  type RhythmEvent,
  singleValue,
  soundingNotes,
  type TimeSignature,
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
import { canHide, classify, hiddenBeatBar, splitAtBeat } from './rhythmErrors';
import {
  atPosition,
  describeEvents,
  levelSchema,
  randomBars,
  rhythmNotation,
  rhythmSound,
  signature,
  signaturesSchema,
} from './rhythmShared';
import { parseWith } from './shared';

const TASKS = ['complete', 'rewrite'] as const;
type Task = (typeof TASKS)[number] | 'dictation';

export const rhythmWriteParamsSchema = z.strictObject({
  signatures: signaturesSchema,
  level: levelSchema,
  /** Write mode's tasks (hear mode is always dictation). */
  tasks: z.array(z.enum(TASKS)).min(1).default(['complete']),
  /** Bars to write in dictation. */
  bars: z.union([z.literal(1), z.literal(2)]).default(1),
  bpm: z.number().int().min(40).max(200).default(72),
});

export type RhythmWriteParams = z.infer<typeof rhythmWriteParamsSchema>;

export interface RhythmWriteData {
  task: Task;
  signature: string;
  bars: number;
  /** Notes already on the staff (the start of the bar to finish). */
  given: RhythmEvent[];
  /** A right answer: the original bar, the clear version, or the rhythm played. */
  answer: RhythmEvent[];
  /** `rewrite`: the unclear version shown. */
  shown?: RhythmEvent[];
  bpm: number;
}

type Built = Omit<RhythmWriteData, 'signature' | 'bpm'>;

/** Most beats left to write when finishing a bar, by level. */
const MISSING_BEATS: Record<1 | 2 | 3, number> = { 1: 1, 2: 2, 3: 3 };

function buildComplete(rng: Rng, ts: TimeSignature, level: 1 | 2 | 3): Built | null {
  const bar = randomBars(rng, ts, level);
  const beat = beatTicksOf(ts);
  const total = barTicks(ts);
  const starts = onsets(bar);
  // Cut on a beat, leaving 1 to MISSING_BEATS beats; never inside a tie.
  const cuts = starts
    .map((t, i) => ({ t, i }))
    .filter(({ t, i }) => {
      const missing = (total - t) / beat;
      return (
        i > 0 &&
        t % beat === 0 &&
        missing >= 1 &&
        missing <= MISSING_BEATS[level] &&
        !bar[i - 1]?.tie
      );
    });
  if (cuts.length === 0) return null;
  const { i } = pick(rng, cuts);
  return { task: 'complete', bars: 1, given: bar.slice(0, i), answer: bar };
}

/** Two bars with one note running over the bar line (it should be two tied notes). */
function acrossBarline(rng: Rng, ts: TimeSignature, level: 1 | 2 | 3): Built | null {
  const rhythm = randomBars(rng, ts, level, 2);
  const second = barsOf(rhythm, ts)[1]?.[0];
  if (second === undefined) return null;
  const [a, b] = [rhythm[second - 1], rhythm[second]];
  if (!a || !b || a.rest || b.rest || a.duration.tuplet || b.duration.tuplet) return null;
  const merged = singleValue(durationTicks(a.duration) + durationTicks(b.duration));
  if (!merged) return null;
  const shown = [
    ...rhythm.slice(0, second - 1),
    { duration: merged, ...(b.tie ? { tie: true } : {}) },
    ...rhythm.slice(second + 1),
  ];
  const answer = rhythm.map((e, i) => (i === second - 1 ? { ...e, tie: true } : e));
  if (!notationIssues(shown, ts).some((x) => x.kind === 'acrossBarline')) return null;
  return { task: 'rewrite', bars: 2, given: [], answer, shown };
}

function buildRewrite(rng: Rng, ts: TimeSignature, level: 1 | 2 | 3): Built | null {
  if (canHide(ts) && rng.next() < 0.6) {
    const shown = hiddenBeatBar(rng, ts, level);
    const { issue } = classify(shown, ts);
    if (issue?.kind !== 'hiddenBeat') return null;
    const answer = splitAtBeat(shown, ts, issue.index, issue.beat);
    if (!answer || notationIssues(answer, ts, { bars: 1 }).length > 0) return null;
    return { task: 'rewrite', bars: 1, given: [], answer, shown };
  }
  return acrossBarline(rng, ts, level);
}

function generate(rng: Rng, params: RhythmWriteParams, mode: Mode): Question<RhythmWriteData> {
  const task: Task = mode === 'hear' ? 'dictation' : pick(rng, params.tasks);
  let built: Built | null = null;
  let text = '';
  for (let attempt = 0; attempt < 200 && !built; attempt++) {
    text = params.signatures[randomInt(rng, params.signatures.length)] as string;
    const ts = signature(text);
    if (task === 'complete') built = buildComplete(rng, ts, params.level);
    else if (task === 'rewrite') built = buildRewrite(rng, ts, params.level);
    else {
      const rhythm = randomBars(rng, ts, params.level, params.bars);
      built = { task, bars: params.bars, given: [], answer: rhythm };
    }
  }
  if (!built) throw new Error(`No ${task} question found for ${params.signatures.join(', ')}`);
  const data: RhythmWriteData = { ...built, signature: text, bpm: params.bpm };
  const ts = signature(text);
  const barWords = data.bars === 1 ? `one bar of ${text}` : `${String(data.bars)} bars of ${text}`;
  const prompt =
    task === 'complete'
      ? { text: `Finish this bar of ${text}: add notes or rests to fill it, written clearly.` }
      : task === 'rewrite'
        ? {
            text: 'This rhythm isn’t written clearly. Write it below so it sounds the same and reads clearly.',
            staff: rhythmNotation(data.shown ?? [], ts),
          }
        : {
            text: `Write the rhythm you hear: ${barWords}, after a bar of clicks.`,
            timed: rhythmSound(data.answer, ts, data.bpm),
          };
  return {
    id: `${task}-${text}-${formatRhythm(data.shown ?? data.answer)}-${String(data.given.length)}-${mode}`,
    generator: rhythmWriteGenerator.id,
    mode,
    prompt,
    input: { kind: 'rhythm', timeSignature: ts, bars: data.bars, given: data.given },
    data,
  };
}

// --- Checking ------------------------------------------------------------------------------------------

function sameEvent(a: RhythmEvent, b: RhythmEvent): boolean {
  return (
    a.duration.value === b.duration.value &&
    a.duration.dots === b.duration.dots &&
    a.duration.tuplet?.actual === b.duration.tuplet?.actual &&
    !!a.rest === !!b.rest &&
    !!a.tie === !!b.tie
  );
}

/** Mistakes as logged for weak spots: "written clearly" taken for… */
const ISSUE_WORDS: Record<NotationIssue['kind'], string> = {
  tooLong: 'too long',
  tooShort: 'too short',
  acrossBarline: 'a note over the bar line',
  hiddenBeat: 'a hidden beat',
  restHidesBeat: 'a rest over the beat',
  incompleteTuplet: 'an unfinished tuplet',
  beamAcrossBeat: 'a beam over the beat',
};

function beatsText(ticks: number, ts: TimeSignature): string {
  const n = ticks / beatTicksOf(ts);
  return `${formatBeats(n)} ${n <= 1 ? 'beat' : 'beats'}`;
}

/** One sentence per notation problem, and the columns to mark. */
function issueText(
  issue: NotationIssue,
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  multiBar: boolean,
): { text: string; marked: number[] } {
  const starts = onsets(events, ts);
  const at = (i: number) => atPosition(starts[i] ?? 0, ts, multiBar);
  const what = (i: number) => (events[i]?.rest ? 'rest' : 'note');
  const sig = `${String(ts.beats)}/${String(ts.unit)}`;
  switch (issue.kind) {
    case 'tooLong':
    case 'tooShort': {
      const holds = multiBar
        ? `${String(issue.expected / barTicks(ts))} bars of ${sig} hold`
        : `a bar of ${sig} holds`;
      return {
        text: `Your rhythm adds up to ${beatsText(issue.ticks, ts)}, but ${holds} ${beatsText(issue.expected, ts)}.`,
        marked: [],
      };
    }
    case 'acrossBarline':
      return {
        text: `The ${what(issue.index)} ${at(issue.index)} runs over the bar line: split it at the bar line and tie the two notes.`,
        marked: [issue.index],
      };
    case 'hiddenBeat': {
      const why =
        meterOf(ts)?.kind === 'compound'
          ? 'every beat of a compound meter should be visible'
          : 'the middle of the bar should be visible';
      return {
        text: `The ${what(issue.index)} ${at(issue.index)} hides beat ${String(issue.beat)} (${why}): split it at the beat${events[issue.index]?.rest ? '' : ' and tie the halves'}.`,
        marked: [issue.index],
      };
    }
    case 'restHidesBeat':
      return {
        text: `The rest ${at(issue.index)} runs over beat ${String(issue.beat)}, so the beat can't be seen: write the silence as two rests, one each side of the beat.`,
        marked: [issue.index],
      };
    case 'incompleteTuplet': {
      const name = events[issue.start]?.duration.tuplet?.actual === 2 ? 'duplet' : 'triplet';
      return {
        text: `The ${name} ${at(issue.start)} isn’t complete: a ${name} fills the time of ${name === 'triplet' ? 'two' : 'three'} of its notes.`,
        marked: Array.from({ length: issue.end - issue.start + 1 }, (_, k) => issue.start + k),
      };
    }
    case 'beamAcrossBeat':
      // Written rhythms are beamed automatically, so this can't happen.
      return { text: 'A beam hides the beat.', marked: issue.group };
  }
}

/** The first beat where two rhythms' onsets differ (ticks), or null. */
function firstOnsetDifference(
  a: readonly RhythmEvent[],
  b: readonly RhythmEvent[],
  ts: TimeSignature,
): number | null {
  const sa = new Set(soundingNotes(a, ts).map((n) => n.start));
  const sb = new Set(soundingNotes(b, ts).map((n) => n.start));
  const diff = [...sa, ...sb].filter((t) => sa.has(t) !== sb.has(t)).sort((x, y) => x - y);
  return diff[0] ?? null;
}

/** The events of one beat, as rhythm text, or null if a note crosses into or out of it. */
function beatText(events: readonly RhythmEvent[], ts: TimeSignature, beat: number): string | null {
  const size = beatTicksOf(ts);
  const starts = onsets(events, ts);
  const inBeat: RhythmEvent[] = [];
  for (const [i, e] of events.entries()) {
    const start = starts[i] ?? 0;
    const end = start + lengthAt(e, start, ts);
    if (end <= beat * size || start >= (beat + 1) * size) continue;
    if (start < beat * size || end > (beat + 1) * size) return null;
    inBeat.push(e);
  }
  return inBeat.length > 0 ? formatRhythm(inBeat) : null;
}

function check(q: Question<RhythmWriteData>, answer: Answer): CheckResult {
  if (answer.kind !== 'rhythm') {
    throw new Error(`Rhythm writing questions don't take ${answer.kind} answers`);
  }
  const d = q.data;
  const ts = signature(d.signature);
  const events = answer.events;
  const multiBar = d.bars > 1;
  const problems: string[] = [];
  const marked = new Set<number>();
  let confusion: CheckResult['confusion'];

  if (events.length === 0) problems.push('Nothing was written.');
  // Finish the bar: the given start stays as it is.
  if (d.task === 'complete' && !d.given.every((g, i) => events[i] && sameEvent(g, events[i]))) {
    problems.push(`Keep the notes you were given (${describeEvents(d.given)}) and add to them.`);
  }
  // Rewrite: the same sound (onsets and lengths). Dictation: the same onsets.
  let lengthNote = '';
  if (d.task === 'rewrite' || d.task === 'dictation') {
    const diff = firstOnsetDifference(d.answer, events, ts);
    const sameLengths =
      JSON.stringify(soundingNotes(d.answer, ts).map((n) => [n.start, n.length])) ===
      JSON.stringify(soundingNotes(events, ts).map((n) => [n.start, n.length]));
    if (diff !== null && events.length > 0) {
      const verb =
        d.task === 'rewrite'
          ? 'should sound the same as the one shown'
          : 'doesn’t match what was played';
      problems.push(
        `Your rhythm ${verb}: the notes first differ ${atPosition(diff, ts, multiBar)}.`,
      );
      if (d.task === 'dictation') {
        const beat = Math.floor(diff / beatTicksOf(ts));
        const expected = beatText(d.answer, ts, beat);
        const given = beatText(events, ts, beat);
        if (expected && given && expected !== given) {
          confusion = { topic: 'rhythmDictation', expected, given };
        }
      }
    } else if (diff === null && !sameLengths) {
      if (d.task === 'rewrite') {
        problems.push(
          'The notes start in the right places, but some are held for a different length (or a rest replaced part of a note): it should sound exactly the same.',
        );
      } else {
        lengthNote =
          ' The notes start in the right places; the answer below holds some of them differently (a note instead of a shorter note and a rest), which is hard to hear on a piano.';
      }
    }
  }
  for (const issue of notationIssues(events, ts, { bars: d.bars })) {
    const { text, marked: m } = issueText(issue, events, ts, multiBar);
    problems.push(text);
    for (const i of m) marked.add(i);
  }
  const correct = problems.length === 0;
  if (!correct && !confusion && d.task !== 'dictation') {
    const issue = notationIssues(events, ts, { bars: d.bars })[0];
    confusion = {
      topic: 'rhythmWriting',
      expected: 'written clearly',
      given: issue ? ISSUE_WORDS[issue.kind] : 'a different rhythm',
    };
  }

  const model = d.task === 'dictation' || d.task === 'rewrite' ? d.answer : events;
  const praise =
    d.task === 'complete'
      ? `Yes: the bar adds up to ${beatsText(barTicks(ts), ts)} and reads clearly.${
          formatRhythm(events) === formatRhythm(d.answer)
            ? ''
            : ` Another ending: ${describeEvents(d.answer.slice(d.given.length))}.`
        }`
      : d.task === 'rewrite'
        ? 'Yes: it sounds the same, and every beat (and bar line) can be seen.'
        : `Yes: ${describeEvents(d.answer)}.${lengthNote}`;
  const message = correct
    ? praise
    : `${problems.slice(0, 3).join(' ')}${
        d.task === 'complete'
          ? ` One way to finish it: ${describeEvents(d.answer.slice(d.given.length))}.`
          : ''
      }`;
  const marks = new Map<number, NotationMark>([...marked].map((i) => [i, 'wrong']));
  return {
    correct,
    feedback: {
      message,
      answer: rhythmNotation(correct ? model : d.answer, ts, {
        mark: correct ? 'correct' : 'expected',
      }),
      ...(events.length > 0 && !correct ? { given: rhythmNotation(events, ts, { marks }) } : {}),
      audio: [],
      timed: rhythmSound(correct ? events : d.answer, ts, d.bpm),
    },
    ...(confusion ? { confusion } : {}),
  };
}

function solve(q: Question<RhythmWriteData>): Answer {
  return { kind: 'rhythm', events: q.data.answer };
}

export const rhythmWriteGenerator: Generator<RhythmWriteParams, RhythmWriteData> = {
  id: 'rhythmWrite',
  modes: ['write', 'hear'],
  parse: (params) => parseWith(rhythmWriteParamsSchema, params),
  generate,
  check,
  solve,
  placement: false,
};
