/**
 * Note values (book ch. 4.2, 4.3, 4.5), read from the staff:
 * - `beats`: how many beats a note lasts in a time signature (a dotted half note is 2 beats in 6/8, 3 in 3/4);
 * - `sum`: the single note as long as some tied notes (§4.7.3: a quarter tied to an eighth is a dotted quarter);
 * - `tuplet`: the plain note a triplet or duplet group lasts as long as.
 */
import { z } from 'zod';
import {
  beatsOf,
  type Duration,
  durationName,
  durationTicks,
  meterOf,
  parseRhythm,
  type RhythmEvent,
  singleValue,
  valueTicks,
} from '../../engine/rhythm';
import { pick, type Rng, shuffle } from '../framework/rng';
import type { Answer, CheckResult, Generator, Mode, Notation, Question } from '../framework/types';
import { cellEvents, rhythmNotation, signature, signaturesSchema } from './rhythmShared';
import { capitalise, parseWith, withArticle } from './shared';

const KINDS = ['beats', 'sum', 'tuplet'] as const;
type Kind = (typeof KINDS)[number];

export const noteValueParamsSchema = z.strictObject({
  kinds: z.array(z.enum(KINDS)).min(1),
  signatures: signaturesSchema.default(['2/4', '3/4', '4/4']),
  /** Most dots on the notes asked about. */
  maxDots: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(1),
  /** Tuplets asked about: triplets, and with this on, duplets too. */
  duplets: z.boolean().default(false),
});

export type NoteValueParams = z.infer<typeof noteValueParamsSchema>;

export interface NoteValueData {
  kind: Kind;
  /** What is shown, in the rhythm text format. */
  shown: string;
  /** For `beats`: the time signature. */
  signature?: string;
  /** The correct option id. */
  answer: string;
  /** Option ids: a beat count ("1.5") or a rhythm value ("q."). */
  choices: string[];
}

/** Notes to ask the beats of, written for a quarter (simple) or dotted-quarter (compound) beat. */
const BEAT_NOTES = ['w', 'h.', 'h', 'q.', 'q', '8.', '8', '16', 'h..', 'q..'];

/** Tied notes and the single value they make (§4.7.3). */
const SUMS = ['q~ 8', 'h~ q', '8~ 16', 'q~ q', '8~ 8', 'h~ h', 'h~ q~ 8', 'q~ 8~ 16', 'w~ h'];

const TUPLETS = ['3[8 8 8]', '3[q q q]', '3[16 16 16]', '2[8 8]', '2[q q]'];

function dotsOf(text: string): number {
  return (text.match(/\./g) ?? []).length;
}

const FRACTIONS: Record<string, string> = {
  '0.25': '¼',
  '0.5': '½',
  '0.75': '¾',
  '0.3333': '⅓',
  '0.6667': '⅔',
  '0.1667': '⅙',
  '0.875': '⅞',
  '0.125': '⅛',
};

/** "½ of a beat", "1 beat", "1½ beats". */
export function beatWord(n: number): string {
  const f = formatBeats(n);
  return n < 1 - 1e-6 ? `${f} of a beat` : Math.abs(n - 1) < 1e-6 ? '1 beat' : `${f} beats`;
}

/** 1.5 → "1½", 0.3333 → "⅓". */
export function formatBeats(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const rest = Math.round((n - whole) * 10000) / 10000;
  if (rest === 0) return String(whole);
  const fraction = FRACTIONS[String(rest)] ?? String(rest);
  return whole === 0 ? fraction : `${String(whole)}${fraction}`;
}

function beatsId(n: number): string {
  return String(Math.round(n * 10000) / 10000);
}

function nameOf(text: string): string {
  const e = parseRhythm(text)[0] as RhythmEvent;
  return durationName(e.duration);
}

function textOf(d: Duration): string {
  return `${d.value}${'.'.repeat(d.dots)}`;
}

/** Plausible wrong single values: the dot forgotten or doubled, the next value up or down. */
function valueChoices(rng: Rng, answer: Duration, maxDots: number): string[] {
  const ticks = durationTicks(answer);
  const near: Duration[] = [
    { value: answer.value, dots: 0 },
    { value: answer.value, dots: 1 },
    { value: answer.value, dots: 2 },
    ...(['w', 'h', 'q', '8', '16'] as const).map((value) => ({ value, dots: 0 as const })),
  ];
  const options = near
    .filter((d) => durationTicks(d) !== ticks && durationTicks(d) <= ticks * 2.5)
    .filter((d) => durationTicks(d) * 3 >= ticks && d.dots <= Math.max(maxDots, answer.dots))
    .map(textOf);
  const unique = [...new Set(options)];
  const chosen = shuffle(rng, unique).slice(0, 3);
  return [textOf(answer), ...chosen].sort(
    (a, b) =>
      durationTicks((parseRhythm(a)[0] as RhythmEvent).duration) -
      durationTicks((parseRhythm(b)[0] as RhythmEvent).duration),
  );
}

function generateBeats(rng: Rng, params: NoteValueParams): Omit<NoteValueData, 'kind'> {
  const text = pick(rng, params.signatures);
  const ts = signature(text);
  const meter = meterOf(ts);
  const fits = BEAT_NOTES.filter((n) => dotsOf(n) <= params.maxDots)
    .flatMap((n) => {
      try {
        return cellEvents(n, ts);
      } catch {
        return []; // no whole note scaled up for a half-note beat
      }
    })
    .filter((e) => durationTicks(e.duration) <= (ts.beats * valueTicks('w')) / ts.unit);
  const note = pick(rng, fits);
  const beats = beatsOf(note.duration, ts);
  // Wrong counts: counting the bottom number's value (the compound-meter slip), the dot forgotten,
  // double and half.
  const unit = valueTicks('w') / ts.unit;
  const plain = durationTicks({ value: note.duration.value, dots: 0 });
  const beat = meter?.beatTicks ?? unit;
  const wrong = [
    durationTicks(note.duration) / unit,
    plain / beat,
    beats * 2,
    beats / 2,
    beats + 1,
  ].filter((n) => Math.abs(n - beats) > 1e-6 && !formatBeats(n).includes('.'));
  const others = shuffle(rng, [...new Set(wrong.map(beatsId))]).slice(0, 3);
  return {
    shown: textOf(note.duration),
    signature: text,
    answer: beatsId(beats),
    choices: [beatsId(beats), ...others].sort((a, b) => Number(a) - Number(b)),
  };
}

function generate(rng: Rng, params: NoteValueParams, mode: Mode): Question<NoteValueData> {
  const kind = pick(rng, params.kinds);
  let data: NoteValueData;
  if (kind === 'beats') {
    data = { kind, ...generateBeats(rng, params) };
  } else if (kind === 'sum') {
    const shown = pick(
      rng,
      SUMS.filter((s) => {
        const d = singleValue(durationTicks(sumOf(s)));
        return d !== null && d.dots <= params.maxDots;
      }),
    );
    const answer = singleValue(durationTicks(sumOf(shown))) as Duration;
    data = {
      kind,
      shown,
      answer: textOf(answer),
      choices: valueChoices(rng, answer, params.maxDots),
    };
  } else {
    const shown = pick(
      rng,
      TUPLETS.filter((t) => params.duplets || t.startsWith('3')),
    );
    const answer = tupletSpan(shown);
    data = { kind, shown, answer: textOf(answer), choices: valueChoices(rng, answer, 1) };
  }
  const options = data.choices.map((c) => ({
    id: c,
    label: kind === 'beats' ? formatBeats(Number(c)) : capitalise(nameOf(c)),
    ...(kind === 'beats' ? { longLabel: beatWord(Number(c)) } : {}),
  }));
  return {
    id: `${kind}-${data.signature ?? ''}-${data.shown}-${mode}`,
    generator: noteValueGenerator.id,
    mode,
    prompt: { text: promptText(data), staff: notation(data) },
    input: { kind: 'choice', options },
    data,
  };
}

/** The tied notes' total, as one (possibly not single-valued) duration. */
function sumOf(text: string): Duration {
  const ticks = parseRhythm(text).reduce((n, e) => n + durationTicks(e.duration), 0);
  const d = singleValue(ticks);
  if (!d) throw new Error(`No single value for ${text}`);
  return d;
}

function tupletSpan(text: string): Duration {
  const events = parseRhythm(text);
  const d = singleValue(events.reduce((n, e) => n + durationTicks(e.duration), 0));
  if (!d) throw new Error(`No single value for ${text}`);
  return d;
}

function promptText(d: NoteValueData): string {
  switch (d.kind) {
    case 'beats':
      return `In ${d.signature ?? ''}, how many beats does this note last?`;
    case 'sum':
      return 'Which single note lasts as long as these tied notes?';
    case 'tuplet':
      return `Which note lasts as long as this ${d.shown.startsWith('3') ? 'triplet' : 'duplet'}?`;
  }
}

function notation(d: NoteValueData, mark?: 'correct' | 'expected'): Notation {
  const events = parseRhythm(d.shown);
  if (d.kind === 'beats') {
    return rhythmNotation(events, signature(d.signature ?? '4/4'), mark ? { mark } : {});
  }
  const beamed = events.every((e) => valueTicks(e.duration.value) <= valueTicks('8'));
  return rhythmNotation(events, undefined, {
    ...(mark ? { mark } : {}),
    ...(d.kind === 'tuplet' && beamed ? { beams: [events.map((_, i) => i)] } : {}),
  });
}

function explain(d: NoteValueData): string {
  const events = parseRhythm(d.shown);
  const first = events[0] as RhythmEvent;
  switch (d.kind) {
    case 'beats': {
      const ts = signature(d.signature ?? '4/4');
      const meter = meterOf(ts);
      const beat = meter ? durationName(meter.beat) : 'beat';
      return `In ${d.signature ?? ''} the beat is ${withArticle(beat)}, so ${withArticle(durationName(first.duration))} lasts ${beatWord(Number(d.answer))}.`;
    }
    case 'sum': {
      const parts = events.map((e) => durationName(e.duration)).join(' + ');
      const name = nameOf(d.answer);
      const dots = dotsOf(d.answer);
      const rule =
        dots === 0
          ? ''
          : dots === 1
            ? ' A dot adds half the note’s value.'
            : ' The first dot adds half the note’s value, the second half of that again.';
      return `${capitalise(parts)} = ${withArticle(name)}.${rule}`;
    }
    case 'tuplet': {
      const tuplet = first.duration.tuplet;
      const plain = durationName({ value: first.duration.value, dots: 0 });
      return tuplet?.actual === 3
        ? `A triplet fits three notes in the time of two: three triplet ${plain}s take the time of two ${plain}s: ${withArticle(nameOf(d.answer))}.`
        : `A duplet fits two notes in the time of three: two duplet ${plain}s take the time of three ${plain}s: ${withArticle(nameOf(d.answer))}.`;
    }
  }
}

function label(d: NoteValueData, id: string): string {
  return d.kind === 'beats' ? beatWord(Number(id)) : withArticle(nameOf(id));
}

function check(q: Question<NoteValueData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') {
    throw new Error(`Note value questions don't take ${answer.kind} answers`);
  }
  const d = q.data;
  const correct = answer.id === d.answer;
  const message = correct
    ? `Yes. ${explain(d)}`
    : `It's ${label(d, d.answer)}, not ${label(d, answer.id)}. ${explain(d)}`;
  return {
    correct,
    feedback: {
      message,
      answer: notation(d, correct ? 'correct' : 'expected'),
      audio: [],
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: `noteValue-${d.kind}`,
            expected: d.kind === 'beats' ? `${d.shown} in ${d.signature ?? ''}` : d.shown,
            given: answer.id,
          },
        }),
  };
}

function solve(q: Question<NoteValueData>): Answer {
  return { kind: 'choice', id: q.data.answer };
}

export const noteValueGenerator: Generator<NoteValueParams, NoteValueData> = {
  id: 'noteValue',
  modes: ['read'],
  parse: (params) => parseWith(noteValueParamsSchema, params),
  generate,
  check,
  solve,
};
