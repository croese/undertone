/**
 * Note values (book ch. 4.2, 4.3, 4.5), read from the staff:
 * - `name`: what a note, or with `rests` a rest, is called;
 * - `rest`: the rest that lasts as long as a note, chosen from four drawn ones;
 * - `fit`: how many shorter notes last as long as a longer one;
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
  NOTE_VALUES,
  type NoteValue,
  parseRhythm,
  type RhythmEvent,
  singleValue,
  valueTicks,
} from '../../engine/rhythm';
import { pick, type Rng, shuffle } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  ChoiceOption,
  Confusion,
  Generator,
  Mode,
  Notation,
  Question,
} from '../framework/types';
import { confusedPair } from '../framework/types';
import { cellEvents, rhythmNotation, signature, signaturesSchema } from './rhythmShared';
import { capitalise, parseWith, withArticle } from './shared';

const KINDS = ['name', 'rest', 'fit', 'beats', 'sum', 'tuplet'] as const;
type Kind = (typeof KINDS)[number];

export const noteValueParamsSchema = z.strictObject({
  kinds: z.array(z.enum(KINDS)).min(1),
  signatures: signaturesSchema.default(['2/4', '3/4', '4/4']),
  /** Most dots on the notes asked about. */
  maxDots: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(1),
  /** Tuplets asked about: triplets, and with this on, duplets too. */
  duplets: z.boolean().default(false),
  /** `name`: ask about rests too. */
  rests: z.boolean().default(false),
  /** `name` and `rest`: the shortest value asked about. */
  shortest: z.enum(['16', '32']).default('16'),
  /** `name` and `rest`: only these answers ("h", "rq."), for a targeted drill. */
  only: z.array(z.string()).min(1).optional(),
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
  /** `fit`: the shorter value counted, e.g. "8". */
  unit?: string;
  /** Option ids: a beat count ("1.5"), a number of notes ("4") or a rhythm value ("q.", "rq"). */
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
  return durationName(e.duration, e.rest);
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

/** The values with up to `maxDots` dots, longest first. No dots on the shortest ones, which are never seen. */
function valuesTo(shortest: '16' | '32', maxDots: number): Duration[] {
  const values = NOTE_VALUES.slice(0, NOTE_VALUES.indexOf(shortest) + 1);
  return values
    .flatMap((value, i) =>
      ([0, 1] as const)
        .filter((dots) => dots <= maxDots && (dots === 0 || i < 4))
        .map((dots) => ({ value, dots })),
    )
    .sort((a, b) => durationTicks(b) - durationTicks(a));
}

/** The answer, the values in `keep`, and up to four in all of the values nearest in length, in a random order. */
function nearValues(
  rng: Rng,
  answer: Duration,
  pool: readonly Duration[],
  keep: readonly Duration[] = [],
): Duration[] {
  const at = pool.findIndex((d) => durationTicks(d) === durationTicks(answer));
  const others = pool
    .map((d, i) => ({ d, far: Math.abs(i - at) }))
    .filter(({ far }) => far > 0)
    .sort((a, b) => a.far - b.far)
    .slice(0, 4)
    .map(({ d }) => d);
  const kept = keep.filter((d) => d !== answer);
  const rest = shuffle(rng, others).filter((d) => !kept.includes(d));
  return shuffle(rng, [answer, ...[...kept, ...rest].slice(0, 3)]);
}

function generateName(rng: Rng, params: NoteValueParams): Omit<NoteValueData, 'kind'> {
  const pool = valuesTo(params.shortest, params.maxDots);
  const { only } = params;
  const asRest = only ? only.every((id) => id.startsWith('r')) : params.rests && rng.next() < 0.5;
  const rest = asRest ? 'r' : '';
  // In a targeted drill, both values mixed up are among the choices every time.
  const targets = only ? pool.filter((d) => only.includes(rest + textOf(d))) : [];
  const answer = pick(rng, only ? targets : pool);
  const shown = rest + textOf(answer);
  return {
    shown,
    answer: shown,
    choices: nearValues(rng, answer, pool, targets).map((d) => rest + textOf(d)),
  };
}

function generateRest(rng: Rng, params: NoteValueParams): Omit<NoteValueData, 'kind'> {
  const only = params.only?.map((id) => id.replace(/^r/, ''));
  const { answer, choices } = generateName(rng, { ...params, rests: false, only });
  return { shown: answer, answer: `r${answer}`, choices: choices.map((c) => `r${c}`) };
}

/** Numbers of notes offered as answers to `fit`. */
const COUNTS = [2, 3, 4, 6, 8, 12, 16];

function generateFit(rng: Rng, params: NoteValueParams): Omit<NoteValueData, 'kind'> {
  const pairs = valuesTo('16', params.maxDots).flatMap((long) =>
    valuesTo('16', 0)
      .map((unit) => ({ long, unit, n: durationTicks(long) / durationTicks(unit) }))
      .filter(({ n }) => COUNTS.includes(n) && n <= 12),
  );
  const { long, unit, n } = pick(rng, pairs);
  const near = [...COUNTS]
    .filter((c) => c !== n)
    .sort(
      (a, b) =>
        Math.abs(COUNTS.indexOf(a) - COUNTS.indexOf(n)) -
        Math.abs(COUNTS.indexOf(b) - COUNTS.indexOf(n)),
    )
    .slice(0, 3);
  return {
    shown: textOf(long),
    unit: textOf(unit),
    answer: String(n),
    choices: [n, ...near].sort((a, b) => a - b).map(String),
  };
}

const LETTERS = ['A', 'B', 'C', 'D'];

function option(kind: Kind, id: string, i: number): ChoiceOption {
  if (kind === 'beats')
    return { id, label: formatBeats(Number(id)), longLabel: beatWord(Number(id)) };
  if (kind === 'fit') return { id, label: id };
  // Drawn, with only a letter to see: the name would give a rest away. Screen readers get the name.
  if (kind === 'rest') {
    const label = LETTERS[i] ?? String(i + 1);
    return {
      id,
      label,
      longLabel: `${label}: ${nameOf(id)}`,
      staff: rhythmNotation(parseRhythm(id), undefined),
    };
  }
  return { id, label: capitalise(nameOf(id)) };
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
  } else if (kind === 'name') {
    data = { kind, ...generateName(rng, params) };
  } else if (kind === 'rest') {
    data = { kind, ...generateRest(rng, params) };
  } else if (kind === 'fit') {
    data = { kind, ...generateFit(rng, params) };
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
  const options = data.choices.map((c, i) => option(kind, c, i));
  return {
    id: `${kind}-${data.signature ?? data.unit ?? ''}-${data.shown}-${mode}`,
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
    case 'name':
      return `What is this ${d.shown.startsWith('r') ? 'rest' : 'note'} called?`;
    case 'rest':
      return 'Which rest lasts as long as this note?';
    case 'fit':
      return `How many ${nameOf(d.unit ?? 'q')}s last as long as this note?`;
    case 'beats':
      return `In ${d.signature ?? ''}, how many beats does this note last?`;
    case 'sum':
      return 'Which single note lasts as long as these tied notes?';
    case 'tuplet':
      return `Which note lasts as long as this ${d.shown.startsWith('3') ? 'triplet' : 'duplet'}?`;
  }
}

function notation(d: NoteValueData, mark?: 'correct' | 'expected'): Notation {
  // The answer to "which rest" is the rest, and to "how many" the short notes themselves.
  let text = d.shown;
  if (mark && d.kind === 'rest') text = d.answer;
  if (mark && d.kind === 'fit') text = Array(Number(d.answer)).fill(d.unit).join(' ');
  const events = parseRhythm(text);
  if (d.kind === 'beats') {
    return rhythmNotation(events, signature(d.signature ?? '4/4'), mark ? { mark } : {});
  }
  const beamed = events.every((e) => valueTicks(e.duration.value) <= valueTicks('8'));
  return rhythmNotation(events, undefined, {
    ...(mark ? { mark } : {}),
    ...(d.kind === 'tuplet' && beamed ? { beams: [events.map((_, i) => i)] } : {}),
  });
}

/** What each value looks like, as a note and as a rest. */
const LOOKS: Record<NoteValue, [note: string, rest: string]> = {
  w: ['is hollow, with no stem', 'is a block that hangs down from a line'],
  h: ['is hollow, with a stem', 'is a block that sits on top of a line'],
  q: ['is filled in, with a stem and no flag', 'is a zigzag'],
  '8': ['has one flag', 'has one hook'],
  '16': ['has two flags', 'has two hooks'],
  '32': ['has three flags', 'has three hooks'],
};

/** "A dotted half rest is a block that sits on top of a line; the dot adds half its length." */
function looks(text: string): string {
  const e = parseRhythm(text)[0] as RhythmEvent;
  const plain = durationName({ value: e.duration.value, dots: 0 }, e.rest);
  const dot = e.duration.dots ? ' The dot beside it adds half its length.' : '';
  return `${capitalise(withArticle(plain))} ${LOOKS[e.duration.value][e.rest ? 1 : 0]}.${dot}`;
}

function explain(d: NoteValueData): string {
  const events = parseRhythm(d.shown);
  const first = events[0] as RhythmEvent;
  switch (d.kind) {
    case 'name':
      return looks(d.shown);
    case 'rest':
      return `The note is ${withArticle(nameOf(d.shown))}, and each note has a rest of the same name. ${looks(d.answer)}`;
    case 'fit': {
      const unit = parseRhythm(d.unit ?? 'q')[0] as RhythmEvent;
      const undotted = durationTicks({ value: first.duration.value, dots: 0 });
      const n = undotted / durationTicks(unit.duration);
      const [long, short] = [nameOf(d.shown), `${nameOf(d.unit ?? 'q')}s`];
      return first.duration.dots
        ? `Without its dot it would last ${String(n)}, and the dot adds half of that: ${withArticle(long)} lasts as long as ${d.answer} ${short}.`
        : `Each value is half the one before, so ${withArticle(long)} lasts as long as ${d.answer} ${short}.`;
    }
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
  if (d.kind === 'beats') return beatWord(Number(id));
  return d.kind === 'fit' ? id : withArticle(nameOf(id));
}

/** The two things mixed up, for weak spots. */
function confused(d: NoteValueData, given: string): { expected: string; given: string } {
  if (d.kind === 'name' || d.kind === 'rest')
    return { expected: nameOf(d.answer), given: nameOf(given) };
  if (d.kind === 'fit') {
    const of = `${nameOf(d.unit ?? 'q')}s in ${withArticle(nameOf(d.shown))}`;
    return { expected: `${d.answer} ${of}`, given: `${given} ${of}` };
  }
  return { expected: d.kind === 'beats' ? `${d.shown} in ${d.signature ?? ''}` : d.shown, given };
}

/** Only the two values mixed up, for `name` and `rest`: the names logged by `confused` say which. */
function focus(params: NoteValueParams, c: Confusion): NoteValueParams | null {
  const kind = (['name', 'rest'] as const).find((k) => c.topic === `noteValue-${k}`);
  if (!kind || !params.kinds.includes(kind)) return null;
  const values = valuesTo(params.shortest, params.maxDots).map(textOf);
  // The answers to `rest` are always rests; `name` asks about both only with `rests`.
  const pools = kind === 'rest' ? ['r'] : params.rests ? ['', 'r'] : [''];
  for (const r of pools) {
    const id = (name: string) => values.map((v) => r + v).find((v) => nameOf(v) === name);
    const pair = confusedPair(id(c.expected), id(c.given));
    if (pair) return { ...params, kinds: [kind], only: pair };
  }
  return null;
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
            ...confused(d, answer.id),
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
  focus,
  generate,
  check,
  solve,
};
