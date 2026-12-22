/**
 * Performance markings (ch. 4's extra lesson): the signs around the notes that say how to play them. Dynamics,
 * articulation, tempo words, repeats, pauses and octave signs, written as short text so that a lesson, a drill and the
 * staff can all share it:
 *
 *   "tempo=Allegro 0:p 0-3:cresc 4:f 4:accent 7:fermata 7:repeat-end"
 *
 * `N:sign` marks column N (from 0), `A-B:sign` a stretch of columns. `performMarkings` turns the marks into sound:
 * the examples you hear do what the page says.
 */
import { durationTicks, type RhythmEvent } from './rhythm';
import type { TimedNote } from './rhythmPlayback';

export const DYNAMICS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'] as const;
export type Dynamic = (typeof DYNAMICS)[number];

const NOTE_SIGNS = [
  'staccato',
  'tenuto',
  'accent',
  'marcato',
  'fermata',
  'breath',
  'caesura',
  'sfz',
  'rit',
  'accel',
] as const;
export type NoteSign = (typeof NOTE_SIGNS)[number];

/** Bar lines: `repeat-start` stands before its column, the others after theirs. */
const BAR_SIGNS = ['repeat-start', 'repeat-end', 'double', 'final'] as const;
export type BarSign = (typeof BAR_SIGNS)[number];

const SPAN_SIGNS = ['cresc', 'dim', 'slur', '8va', '8vb', 'ending1', 'ending2'] as const;
export type SpanSign = (typeof SPAN_SIGNS)[number];

export interface Markings {
  /** A tempo word over the start, e.g. "Allegro". */
  tempo?: string;
  /** A treble clef with a small 8 below: everything sounds an octave lower than written. */
  clef8?: boolean;
  dynamics: { at: number; sign: Dynamic }[];
  signs: { at: number; sign: NoteSign }[];
  bars: { at: number; sign: BarSign }[];
  spans: { from: number; to: number; sign: SpanSign }[];
}

const isOneOf = <T extends string>(list: readonly T[], s: string): s is T =>
  (list as readonly string[]).includes(s);

export function parseMarkings(text: string): Markings {
  const m: Markings = { dynamics: [], signs: [], bars: [], spans: [] };
  for (const token of text.split(/\s+/).filter(Boolean)) {
    if (token === 'clef8') {
      m.clef8 = true;
      continue;
    }
    if (token.startsWith('tempo=')) {
      m.tempo = token.slice('tempo='.length).replace(/_/g, ' ');
      continue;
    }
    const [, first, last, sign = ''] = /^(\d+)(?:-(\d+))?:(.+)$/.exec(token) ?? [];
    const at = Number(first);
    if (last !== undefined && isOneOf(SPAN_SIGNS, sign) && Number(last) >= at)
      m.spans.push({ from: at, to: Number(last), sign });
    else if (first !== undefined && last === undefined && isOneOf(DYNAMICS, sign))
      m.dynamics.push({ at, sign });
    else if (first !== undefined && last === undefined && isOneOf(NOTE_SIGNS, sign))
      m.signs.push({ at, sign });
    else if (first !== undefined && last === undefined && isOneOf(BAR_SIGNS, sign))
      m.bars.push({ at, sign });
    else throw new Error(`Unknown marking "${token}"`);
  }
  return m;
}

const SPOKEN: Partial<Record<Dynamic | NoteSign | BarSign | SpanSign, string>> = {
  cresc: 'crescendo hairpin',
  dim: 'diminuendo hairpin',
  breath: 'breath mark',
  rit: 'rit.',
  accel: 'accel.',
  ending1: 'first ending',
  ending2: 'second ending',
  'repeat-start': 'start repeat sign before it',
  'repeat-end': 'end repeat sign after it',
  double: 'double bar line after it',
  final: 'final bar line after it',
};

/** For screen readers: "Tempo: Allegro; note 1: p; notes 1 to 4: crescendo hairpin". */
export function describeMarkings(m: Markings): string {
  const name = (s: Dynamic | NoteSign | BarSign | SpanSign) => SPOKEN[s] ?? s;
  return [
    ...(m.tempo ? [`tempo: ${m.tempo}`] : []),
    ...(m.clef8 ? ['a small 8 under the clef'] : []),
    ...[...m.dynamics, ...m.signs, ...m.bars]
      .sort((a, b) => a.at - b.at)
      .map(({ at, sign }) => `note ${String(at + 1)}: ${name(sign)}`),
    ...m.spans.map(
      ({ from, to, sign }) => `notes ${String(from + 1)} to ${String(to + 1)}: ${name(sign)}`,
    ),
  ].join('; ');
}

/**
 * The columns in the order they're played: a repeated stretch twice, its first ending only the first time. Without a
 * start sign, the repeat goes back to the beginning.
 */
export function playingOrder(count: number, m: Markings): number[] {
  const order: number[] = [];
  let start = 0;
  const first = m.spans.find((s) => s.sign === 'ending1');
  for (let i = 0; i < count; i++) {
    if (m.bars.some((b) => b.sign === 'repeat-start' && b.at === i)) start = i;
    order.push(i);
    if (!m.bars.some((b) => b.sign === 'repeat-end' && b.at === i)) continue;
    for (let j = start; j <= i; j++) if (!first || j < first.from || j > first.to) order.push(j);
    start = i + 1;
  }
  return order;
}

const VELOCITY: Record<Dynamic, number> = {
  ppp: 18,
  pp: 32,
  p: 46,
  mp: 60,
  mf: 74,
  f: 92,
  ff: 108,
  fff: 122,
};
/** Without a dynamic, moderately loud. */
const PLAIN = VELOCITY.mf;
/** How far a hairpin goes when no dynamic follows it. */
const HAIRPIN = 34;

/** How loud each column is, before accents: the last dynamic, moving evenly along a hairpin. */
function loudness(count: number, m: Markings): number[] {
  const at = new Map(m.dynamics.map((d) => [d.at, VELOCITY[d.sign]]));
  const out: number[] = [];
  let now = PLAIN;
  for (let i = 0; i < count; i++) {
    now = at.get(i) ?? now;
    out[i] = now;
    const pin = m.spans.find((s) => (s.sign === 'cresc' || s.sign === 'dim') && s.from === i);
    if (!pin || pin.to === pin.from) continue;
    const goal =
      at.get(pin.to) ?? at.get(pin.to + 1) ?? now + (pin.sign === 'cresc' ? HAIRPIN : -HAIRPIN);
    const from = now;
    for (let j = i + 1; j <= pin.to && j < count; j++)
      out[j] = from + ((goal - from) * (j - i)) / (pin.to - i);
    now = goal;
    // On to the hairpin's last column, where the next one may start.
    i = pin.to - 1;
  }
  return out;
}

/** Each note's share of its written length that sounds: a little less than all of it, unless it's marked. */
const LENGTH = { plain: 0.9, staccato: 0.4, marcato: 0.7, full: 1 };

/** What the marked notes sound like. `pitches`: each column's keys as written, ignored for rests. */
export function performMarkings(
  events: readonly RhythmEvent[],
  pitches: readonly (readonly number[])[],
  m: Markings,
  secondsPerTick: number,
): TimedNote[] {
  const loud = loudness(events.length, m);
  const has = (i: number, sign: NoteSign) => m.signs.some((s) => s.at === i && s.sign === sign);
  const inside = (i: number, sign: SpanSign) =>
    m.spans.some((s) => s.sign === sign && i >= s.from && i <= s.to);
  const change = m.signs.find((s) => s.sign === 'rit' || s.sign === 'accel');
  const notes: TimedNote[] = [];
  let time = 0;
  let held: TimedNote | null = null;
  for (const i of playingOrder(events.length, m)) {
    const event = events[i] as RhythmEvent;
    // Each note after "rit." is a little longer than the one before; after "accel.", shorter.
    const steps = change ? Math.max(0, i - change.at + 1) : 0;
    const pace = change?.sign === 'rit' ? 1 + 0.16 * steps : 0.9 ** steps;
    const written = durationTicks(event.duration) * secondsPerTick * pace;
    const lasts = written * (has(i, 'fermata') ? 2 : 1);
    const slurred = m.spans.some((s) => s.sign === 'slur' && i >= s.from && i < s.to);
    const share = has(i, 'staccato')
      ? LENGTH.staccato
      : has(i, 'marcato')
        ? LENGTH.marcato
        : slurred || has(i, 'tenuto') || event.tie
          ? LENGTH.full
          : LENGTH.plain;
    if (event.rest) held = null;
    else if (held) held.length += lasts * share;
    else {
      const octave = (inside(i, '8va') ? 12 : 0) - (inside(i, '8vb') || m.clef8 ? 12 : 0);
      const extra = has(i, 'sfz') ? 40 : has(i, 'marcato') ? 34 : has(i, 'accent') ? 26 : 0;
      held = {
        midis: (pitches[i] ?? []).map((p) => p + octave),
        start: time,
        length: lasts * share,
        velocity: Math.round(Math.min(127, Math.max(10, (loud[i] ?? PLAIN) + extra))),
      };
      notes.push(held);
    }
    if (!event.tie) held = null;
    time += lasts;
    // A breath is a small gap, a caesura a real stop.
    if (has(i, 'breath')) time += 0.3;
    if (has(i, 'caesura')) time += 0.8;
  }
  return notes;
}
