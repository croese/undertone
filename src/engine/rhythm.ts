/**
 * Rhythm and meter (book chapter 4; PLAN M5). Pure: durations, time signatures and meters, a short text
 * format for rhythms, bars and beams, notation checks, and timing.
 *
 * Durations are counted in ticks, integers so sums are exact: a whole note is WHOLE ticks, chosen so that
 * every value down to a 32nd, with up to two dots or inside a triplet, duplet or quadruplet, is a whole
 * number of ticks.
 *
 * Meter (book §4.4): the top number of 2, 3 or 4 is a *simple* meter (beats divide in two; the beat is the
 * bottom number's value); 6, 9 or 12 is *compound* (beats divide in three; the beat is a dotted note, and
 * the bottom number gives the division). Two beats a bar is duple, three triple, four quadruple.
 */

export type NoteValue = 'w' | 'h' | 'q' | '8' | '16' | '32';
export const NOTE_VALUES: readonly NoteValue[] = ['w', 'h', 'q', '8', '16', '32'];

/** `actual` notes in the time of `normal` (a triplet is 3:2, a duplet 2:3, a quadruplet 4:3). */
export interface Tuplet {
  actual: number;
  normal: number;
}
export const TRIPLET: Tuplet = { actual: 3, normal: 2 };
export const DUPLET: Tuplet = { actual: 2, normal: 3 };
export const QUADRUPLET: Tuplet = { actual: 4, normal: 3 };

export interface Duration {
  value: NoteValue;
  dots: 0 | 1 | 2;
  tuplet?: Tuplet;
}

/** One note or rest. `tie`: tied to the next event (same pitch, one longer sound). */
export interface RhythmEvent {
  duration: Duration;
  rest?: boolean;
  tie?: boolean;
}

export interface TimeSignature {
  beats: number;
  unit: number;
  /** Written as a sign instead of numbers: C for 4/4 (common time), C with a line through it for 2/2 (cut time). */
  symbol?: 'C' | 'C|';
  /** How an uneven bar divides, in units of the bottom number: 5/8 as 3 + 2. */
  groups?: readonly number[];
}

export const WHOLE = 3840;
const DIVISOR: Record<NoteValue, number> = { w: 1, h: 2, q: 4, '8': 8, '16': 16, '32': 32 };

export function valueTicks(value: NoteValue): number {
  return WHOLE / DIVISOR[value];
}

export function durationTicks(d: Duration): number {
  const base = valueTicks(d.value);
  // A dot adds half the value, a second dot half of that (§4.3).
  const dotted = base * (d.dots === 0 ? 1 : d.dots === 1 ? 1.5 : 1.75);
  return d.tuplet ? (dotted * d.tuplet.normal) / d.tuplet.actual : dotted;
}

/** A rhythm's length in ticks. Pass the time signature so bar rests fill their bars. */
export function eventsTicks(events: readonly RhythmEvent[], ts?: TimeSignature): number {
  let t = 0;
  for (const e of events) t += lengthAt(e, t, ts);
  return t;
}

// --- Time signatures and meter -----------------------------------------------------------------------

/** "3/4"; "C" and "C|" for the common-time and cut-time signs; "5/8:3+2" for an uneven bar and its groups. */
export function parseTimeSignature(text: string): TimeSignature {
  const t = text.trim();
  if (t === 'C') return { beats: 4, unit: 4, symbol: 'C' };
  if (t === 'C|') return { beats: 2, unit: 2, symbol: 'C|' };
  const m = /^(\d+)\/(\d+)(?::(\d+(?:\+\d+)+))?$/.exec(t);
  const beats = Number(m?.[1]);
  const unit = Number(m?.[2]);
  if (!m || beats < 1 || ![1, 2, 4, 8, 16, 32].includes(unit)) {
    throw new Error(`Not a time signature: "${text}"`);
  }
  const groups = m[3]?.split('+').map(Number);
  if (!groups) return { beats, unit };
  if (groups.includes(0) || groups.reduce((a, b) => a + b) !== beats) {
    throw new Error(`The groups don't fill the bar: "${text}"`);
  }
  return { beats, unit, groups };
}

export function formatTimeSignature(ts: TimeSignature): string {
  return `${String(ts.beats)}/${String(ts.unit)}`;
}

export type MeterKind = 'simple' | 'compound';
export type BeatGrouping = 'duple' | 'triple' | 'quadruple';

export interface Meter {
  kind: MeterKind;
  grouping: BeatGrouping;
  /** Beats in a bar (6/8 has two). */
  beatsPerBar: number;
  /** The beat as a note value: a quarter in 3/4, a dotted quarter in 6/8. */
  beat: Duration;
  beatTicks: number;
  /** The beat's normal division: an eighth in 3/4 and in 6/8. */
  divisionTicks: number;
}

const GROUPING: Record<number, BeatGrouping> = { 2: 'duple', 3: 'triple', 4: 'quadruple' };

function unitValue(unit: number): NoteValue {
  const value = NOTE_VALUES.find((v) => DIVISOR[v] === unit);
  if (!value) throw new Error(`No note value for a bottom number of ${String(unit)}`);
  return value;
}

/** The meter a time signature shows, or null for one the book doesn't classify (5/4, 7/8…). */
export function meterOf(ts: TimeSignature): Meter | null {
  const unit = valueTicks(unitValue(ts.unit));
  const simple = GROUPING[ts.beats];
  if (simple) {
    return {
      kind: 'simple',
      grouping: simple,
      beatsPerBar: ts.beats,
      beat: { value: unitValue(ts.unit), dots: 0 },
      beatTicks: unit,
      divisionTicks: unit / 2,
    };
  }
  const compound = ts.beats % 3 === 0 ? GROUPING[ts.beats / 3] : undefined;
  if (compound && ts.unit >= 2) {
    return {
      kind: 'compound',
      grouping: compound,
      beatsPerBar: ts.beats / 3,
      beat: { value: unitValue(ts.unit / 2), dots: 1 },
      beatTicks: unit * 3,
      divisionTicks: unit,
    };
  }
  return null;
}

/** "compound duple", in the book's order (§4.4). */
export function meterName(meter: Pick<Meter, 'kind' | 'grouping'>): string {
  return `${meter.kind} ${meter.grouping}`;
}

export function barTicks(ts: TimeSignature): number {
  return ts.beats * valueTicks(unitValue(ts.unit));
}

/** Beat length in ticks; for meters without a classification, the bottom number's value. */
export function beatTicksOf(ts: TimeSignature): number {
  return meterOf(ts)?.beatTicks ?? valueTicks(unitValue(ts.unit));
}

/**
 * Where each group of an uneven bar starts, in ticks from the bar line (5/8 as 3 + 2: the 1st and 4th eighths), or null
 * without `groups`.
 */
export function groupStarts(ts: TimeSignature): number[] | null {
  if (!ts.groups) return null;
  const unit = valueTicks(unitValue(ts.unit));
  let at = 0;
  return ts.groups.map((n) => {
    const start = at;
    at += n * unit;
    return start;
  });
}

// --- Text format ---------------------------------------------------------------------------------------

/**
 * Rhythms as text, for drill JSON, lessons and tests: values `w h q 8 16 32`, a `.` per dot, a leading
 * `r` for a rest, a trailing `~` to tie to the next note, and tuplet groups `3[8 8 8]` (triplet),
 * `2[8 8]` (duplet), `4[8 8 8 8]` (quadruplet). E.g. `q. 8 3[8 8 8] h~ 8 r8`.
 */
export function parseRhythm(text: string): RhythmEvent[] {
  const events: RhythmEvent[] = [];
  let tuplet: Tuplet | undefined;
  for (const raw of text.trim().split(/\s+/).filter(Boolean)) {
    let token = raw;
    const open = /^([234])\[/.exec(token);
    if (open) {
      if (tuplet) throw new Error(`Nested tuplet in "${text}"`);
      tuplet = { 2: DUPLET, 3: TRIPLET, 4: QUADRUPLET }[Number(open[1]) as 2 | 3 | 4];
      token = token.slice(open[0].length);
    }
    const close = token.endsWith(']');
    if (close) token = token.slice(0, -1);
    const m = /^(r?)(w|h|q|8|16|32)(\.{0,2})(~?)$/.exec(token);
    if (!m) throw new Error(`Not a rhythm value: "${raw}" in "${text}"`);
    const event: RhythmEvent = {
      duration: {
        value: m[2] as NoteValue,
        dots: (m[3] ?? '').length as 0 | 1 | 2,
        ...(tuplet ? { tuplet } : {}),
      },
    };
    if (m[1]) event.rest = true;
    if (m[4]) event.tie = true;
    events.push(event);
    if (close) {
      if (!tuplet) throw new Error(`"]" without a tuplet in "${text}"`);
      tuplet = undefined;
    }
  }
  if (tuplet) throw new Error(`Unclosed tuplet in "${text}"`);
  return events;
}

function formatDuration(d: Duration): string {
  return `${d.value}${'.'.repeat(d.dots)}`;
}

export function formatRhythm(events: readonly RhythmEvent[]): string {
  const groups = tupletGroups(events);
  return events
    .map((e, i) => {
      const group = groups.find((g) => g.start === i || g.end === i);
      const open = group?.start === i ? `${String(group.tuplet.actual)}[` : '';
      const close = group?.end === i ? ']' : '';
      return `${open}${e.rest ? 'r' : ''}${formatDuration(e.duration)}${e.tie ? '~' : ''}${close}`;
    })
    .join(' ');
}

function sameTuplet(a: Tuplet | undefined, b: Tuplet): boolean {
  return a?.actual === b.actual && a.normal === b.normal;
}

/**
 * Whether tuplet events make one whole group: together they last `normal` of some note value, no shorter than their
 * shortest (a triplet of eighths, or of a quarter and an eighth, lasts two eighths). A lone event isn't a group.
 */
function isWholeTuplet(group: readonly RhythmEvent[], tuplet: Tuplet): boolean {
  if (group.length < 2) return false;
  const span = eventsTicks(group);
  const shortest = Math.min(...group.map((e) => valueTicks(e.duration.value)));
  return NOTE_VALUES.some(
    (v) => valueTicks(v) >= shortest && valueTicks(v) * tuplet.normal === span,
  );
}

/**
 * Consecutive events in the same kind of tuplet, split into whole groups (3 triplet eighths each…). The events don't say
 * where a group ends, so some runs can be read two ways: a quarter, two eighths and a quarter are one quarter-note
 * triplet, or two triplets of a quarter and an eighth. Each group is then the shortest that leaves whole groups after it
 * (here, two). A run that can't be split into whole groups gives the whole ones at its start, then the rest as one
 * unfinished group.
 */
export function tupletGroups(
  events: readonly RhythmEvent[],
): { start: number; end: number; tuplet: Tuplet }[] {
  const groups: { start: number; end: number; tuplet: Tuplet }[] = [];
  let from = 0;
  while (from < events.length) {
    const tuplet = events[from]?.duration.tuplet;
    if (!tuplet) {
      from++;
      continue;
    }
    let to = from + 1;
    while (to < events.length && sameTuplet(events[to]?.duration.tuplet, tuplet)) to++;
    /** The ends (exclusive) of the whole groups that can start at `start`, shortest first. */
    const ends = (start: number) =>
      Array.from({ length: to - start }, (_, k) => start + k + 1).filter((end) =>
        isWholeTuplet(events.slice(start, end), tuplet),
      );
    // From the end of the run back: the places from which the rest splits into whole groups.
    const splits = new Set([to]);
    for (let i = to - 1; i >= from; i--) if (ends(i).some((end) => splits.has(end))) splits.add(i);
    for (let start = from; start < to;) {
      const whole = ends(start);
      const end = whole.find((e) => splits.has(e)) ?? whole[0] ?? to;
      groups.push({ start, end: end - 1, tuplet });
      start = end;
    }
    from = to;
  }
  return groups;
}

/**
 * The same rhythm in other note values: `steps` doublings longer (negative: shorter). A quarter-beat
 * pattern scaled by 1 is the same rhythm written for a half-note beat (2/2), by -1 for an eighth (3/8).
 */
export function scaleRhythm(events: readonly RhythmEvent[], steps: number): RhythmEvent[] {
  return events.map((e) => {
    const index = NOTE_VALUES.indexOf(e.duration.value) - steps;
    const value = NOTE_VALUES[index];
    if (!value) throw new Error(`Can't scale ${e.duration.value} by ${String(steps)}`);
    return { ...e, duration: { ...e.duration, value } };
  });
}

// --- Values --------------------------------------------------------------------------------------------

/** The single value (with up to two dots, no tuplet) that lasts `ticks`, or null (§4.7.3). */
export function singleValue(ticks: number): Duration | null {
  for (const value of NOTE_VALUES) {
    for (const dots of [0, 1, 2] as const) {
      if (durationTicks({ value, dots }) === ticks) return { value, dots };
    }
  }
  return null;
}

const VALUE_NAMES: Record<NoteValue, string> = {
  w: 'whole note',
  h: 'half note',
  q: 'quarter note',
  '8': 'eighth note',
  '16': '16th note',
  '32': '32nd note',
};

/** "dotted quarter note", "double-dotted half rest", "triplet eighth note". */
export function durationName(d: Duration, rest = false): string {
  const dots = d.dots === 0 ? '' : d.dots === 1 ? 'dotted ' : 'double-dotted ';
  const tuplet = d.tuplet
    ? `${{ 2: 'duplet', 3: 'triplet', 4: 'quadruplet' }[d.tuplet.actual] ?? 'tuplet'} `
    : '';
  const name = VALUE_NAMES[d.value];
  return `${tuplet}${dots}${rest ? name.replace('note', 'rest') : name}`;
}

/** How many beats of the meter a duration lasts (1.5 for a dotted quarter in 4/4). */
export function beatsOf(d: Duration, ts: TimeSignature): number {
  return durationTicks(d) / beatTicksOf(ts);
}

// --- Bars and beams ------------------------------------------------------------------------------------

/**
 * A whole rest at the start of a bar is a bar rest: it fills the whole bar in any meter (a bar of 3/4, 6/8
 * or 5/4 too), as the book and engravers write a silent bar.
 */
export function isBarRest(e: RhythmEvent, start: number, ts: TimeSignature): boolean {
  const d = e.duration;
  return !!e.rest && d.value === 'w' && d.dots === 0 && !d.tuplet && start % barTicks(ts) === 0;
}

/**
 * An event's length in ticks, starting at `start`. With a time signature, a bar rest lasts the bar;
 * without one, every event lasts its written value.
 */
export function lengthAt(e: RhythmEvent, start: number, ts?: TimeSignature): number {
  return ts && isBarRest(e, start, ts) ? barTicks(ts) : durationTicks(e.duration);
}

/**
 * Where each event starts, in ticks. Pass the time signature so bar rests fill their bars. `from`: where the first one
 * starts, for a rhythm that begins with a pickup (`pickupStart`).
 */
export function onsets(events: readonly RhythmEvent[], ts?: TimeSignature, from = 0): number[] {
  const out: number[] = [];
  let t = from;
  for (const e of events) {
    out.push(t);
    t += lengthAt(e, t, ts);
  }
  return out;
}

/** Sounding notes with ties joined: start and length in ticks, and the first event's index. */
export function soundingNotes(
  events: readonly RhythmEvent[],
  ts?: TimeSignature,
): { index: number; start: number; length: number }[] {
  const starts = onsets(events, ts);
  const out: { index: number; start: number; length: number }[] = [];
  let tiedFrom: { index: number; start: number; length: number } | null = null;
  events.forEach((e, i) => {
    const length = durationTicks(e.duration);
    if (e.rest) {
      tiedFrom = null;
      return;
    }
    if (tiedFrom) tiedFrom.length += length;
    else {
      tiedFrom = { index: i, start: starts[i] as number, length };
      out.push(tiedFrom);
    }
    if (!e.tie) tiedFrom = null;
  });
  return out;
}

/**
 * How far into its bar a rhythm starts, in ticks: 0, or with a pickup of `pickup` ticks, that long before the first full
 * bar. A pickup is the end of a bar whose start isn't written.
 */
export function pickupStart(ts: TimeSignature, pickup = 0): number {
  const bar = barTicks(ts);
  if (pickup < 0 || pickup >= bar) throw new Error('A pickup is shorter than a bar');
  return pickup === 0 ? 0 : bar - pickup;
}

/**
 * Event indices per bar. An event that crosses a bar line is put in the bar it starts in. With a `pickup` (its length in
 * ticks), the first "bar" is the pickup.
 */
export function bars(events: readonly RhythmEvent[], ts: TimeSignature, pickup = 0): number[][] {
  const bar = barTicks(ts);
  const out: number[][] = [];
  onsets(events, ts, pickupStart(ts, pickup)).forEach((start, i) => {
    const n = Math.floor(start / bar);
    while (out.length <= n) out.push([]);
    (out[n] as number[]).push(i);
  });
  return out;
}

/**
 * Beam groups (§4.6: beam to show the beat): consecutive eighths and shorter, not rests, within one beat
 * (a dotted beat in compound meters). A tuplet group is beamed on its own. Single notes aren't groups. An uneven bar with an
 * eighth or shorter at the bottom is beamed by its `groups`.
 */
export function beamGroups(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  pickup = 0,
): number[][] {
  const beat = beatTicksOf(ts);
  const bar = barTicks(ts);
  const starts = onsets(events, ts, pickupStart(ts, pickup));
  const uneven = ts.unit >= 8 ? groupStarts(ts) : null;
  /** Which beat of its bar a moment is in, from 0. */
  const beatAt = (inBar: number) =>
    uneven ? uneven.filter((s) => s <= inBar).length - 1 : Math.floor(inBar / beat);
  const tuplets = tupletGroups(events);
  const groups: number[][] = [];
  let current: number[] = [];
  let currentBeat = -1;
  let currentTuplet = -1;
  const flush = () => {
    if (current.length > 1) groups.push(current);
    current = [];
  };
  events.forEach((e, i) => {
    const start = starts[i] as number;
    const beamable = !e.rest && valueTicks(e.duration.value) <= valueTicks('8');
    const beatIndex = Math.floor(start / bar) * 1000 + beatAt(start % bar);
    const tupletIndex = tuplets.findIndex((g) => i >= g.start && i <= g.end);
    const end = start + durationTicks(e.duration);
    // A beamed note must also end inside its beat (a dotted eighth across the beat isn't beamed in).
    const endsInBeat = uneven
      ? beatAt((end - 1) % bar) === beatAt(start % bar)
      : Math.ceil(end / beat) - 1 === Math.floor(start / beat) || end % beat === 0;
    if (!beamable || !endsInBeat || beatIndex !== currentBeat || tupletIndex !== currentTuplet) {
      flush();
    }
    if (beamable && endsInBeat) {
      current.push(i);
      currentBeat = beatIndex;
      currentTuplet = tupletIndex;
    } else {
      currentBeat = -1;
      currentTuplet = -1;
    }
  });
  flush();
  return groups;
}

// --- Notation checks (§4.6) ----------------------------------------------------------------------------

/**
 * Whether a beam group (consecutive event indices) is accepted in some common engraving convention. The
 * book beams one beat at a time (§4.6), but many engravers also beam whole beats together: four eighths in
 * 2/4, beats 1–2 or 3–4 of 4/4, 4+2 or a whole bar of 3/4. So a group is accepted when it stays inside one
 * beat, or runs from a beat to a later beat in the same bar without crossing the middle of a quadruple bar.
 * Anything else (beamed across the middle of 4/4, a compound meter beamed in twos, a simple meter beamed in
 * threes) hides the beat in every convention.
 */
export function isAcceptedBeamGroup(
  events: readonly RhythmEvent[],
  group: readonly number[],
  ts: TimeSignature,
): boolean {
  const first = group[0];
  const last = group.at(-1);
  if (first === undefined || last === undefined) return true;
  const starts = onsets(events, ts);
  const beat = beatTicksOf(ts);
  const bar = barTicks(ts);
  const start = starts[first] as number;
  const lastEvent = events[last];
  const end = (starts[last] as number) + (lastEvent ? durationTicks(lastEvent.duration) : 0);
  if (Math.floor(start / beat) === Math.floor((end - 1) / beat)) return true;
  const barStart = Math.floor(start / bar) * bar;
  const from = start - barStart;
  const to = end - barStart;
  if (from % beat !== 0 || to % beat !== 0 || to > bar) return false;
  const quadruple = meterOf(ts)?.grouping === 'quadruple';
  return !(quadruple && from < bar / 2 && to > bar / 2);
}

export type NotationIssue =
  /** The rhythm lasts longer or shorter than its bars: `ticks` is the whole rhythm, `expected` the bars. */
  | { kind: 'tooLong'; ticks: number; expected: number }
  | { kind: 'tooShort'; ticks: number; expected: number }
  /** A note or rest runs over a bar line (it should be split and tied). */
  | { kind: 'acrossBarline'; index: number }
  /**
   * A beam joins notes from different beats so that the beat can't be seen, in any convention (see
   * `isAcceptedBeamGroup`: half-bar beaming in 4/4 isn't an issue).
   */
  | { kind: 'beamAcrossBeat'; group: number[] }
  /**
   * A note starting off the beat runs over a beat the reader needs to see: the middle of a quadruple bar
   * (beat 3 of 4/4), or any beat in a compound meter. Write it as two tied notes.
   */
  | { kind: 'hiddenBeat'; index: number; beat: number }
  /**
   * A rest runs over a beat (`beat`, 1-based, the first one it hides): a silence across a beat is written
   * as two rests, one each side (§4.6). Allowed: a bar rest, a half rest on beat 1 or 3 of 4/4, and a
   * dotted rest that fills one compound beat.
   */
  | { kind: 'restHidesBeat'; index: number; beat: number }
  /**
   * A tuplet group that isn't whole: two triplet eighths, say, where three fill a quarter (M5b: written
   * rhythms). `start` and `end` are event indices.
   */
  | { kind: 'incompleteTuplet'; start: number; end: number };

/**
 * The first beat (1-based) a rest hides, or null. `pos` is where it starts in its bar. Bar rests, and the
 * standard shortcuts, hide nothing: a half rest on beat 1 or 3 of 4/4 (never across the middle) and a
 * dotted rest one compound beat long on the beat.
 */
function restHidesBeat(e: RhythmEvent, pos: number, ts: TimeSignature): number | null {
  if (e.duration.tuplet || isBarRest(e, pos, ts)) return null;
  const beat = beatTicksOf(ts);
  const end = pos + durationTicks(e.duration);
  const first = Math.floor(pos / beat) + 1; // the first beat boundary after the start
  // Within one beat, which includes a dotted-quarter rest on a beat of 6/8 (one whole compound beat).
  if (first * beat >= end) return null;
  const d = e.duration;
  const quarter = valueTicks('q');
  const halfIn44 =
    ts.beats === 4 &&
    ts.unit === 4 &&
    d.value === 'h' &&
    d.dots === 0 &&
    (pos === 0 || pos === 2 * quarter);
  return halfIn44 ? null : first + 1;
}

/**
 * What's wrong with how a rhythm is written in a time signature, meant to fill `bars` bars (by default as
 * many as it starts in). `beams` are the beam groups as written (event indices); leave it out to check
 * against automatic beaming (which never has beam issues).
 */
export function notationIssues(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  options: { bars?: number; beams?: readonly (readonly number[])[] } = {},
): NotationIssue[] {
  const issues: NotationIssue[] = [];
  const bar = barTicks(ts);
  const meter = meterOf(ts);
  const beat = beatTicksOf(ts);
  const starts = onsets(events, ts);
  const total = eventsTicks(events, ts);
  const expected = (options.bars ?? Math.max(1, Math.ceil(total / bar))) * bar;
  if (total > expected) issues.push({ kind: 'tooLong', ticks: total, expected });
  if (total < expected) issues.push({ kind: 'tooShort', ticks: total, expected });

  events.forEach((e, i) => {
    const s = starts[i] as number;
    const end = s + lengthAt(e, s, ts);
    const barStart = Math.floor(s / bar) * bar;
    if (end > barStart + bar) {
      issues.push({ kind: 'acrossBarline', index: i });
      return;
    }
    if (e.rest) {
      const hidden = restHidesBeat(e, s - barStart, ts);
      if (hidden !== null) issues.push({ kind: 'restHidesBeat', index: i, beat: hidden });
      return;
    }
    if (e.duration.tuplet || (s - barStart) % beat === 0) return; // tuplets, and notes on a beat
    // Beat boundaries strictly inside the note: start < boundary < end.
    for (let b = Math.floor((s - barStart) / beat) + 1; barStart + b * beat < end; b++) {
      const middle = meter?.grouping === 'quadruple' && b === 2;
      if (middle || meter?.kind === 'compound') {
        issues.push({ kind: 'hiddenBeat', index: i, beat: b + 1 });
        break;
      }
    }
  });
  for (const g of tupletGroups(events)) {
    if (!isWholeTuplet(events.slice(g.start, g.end + 1), g.tuplet)) {
      issues.push({ kind: 'incompleteTuplet', start: g.start, end: g.end });
    }
  }
  for (const group of options.beams ?? []) {
    if (!isAcceptedBeamGroup(events, group, ts)) {
      issues.push({ kind: 'beamAcrossBeat', group: [...group] });
    }
  }
  return issues;
}

/** Does a rhythm exactly fill whole bars, written correctly? */
export function isWellWritten(events: readonly RhythmEvent[], ts: TimeSignature): boolean {
  return eventsTicks(events, ts) % barTicks(ts) === 0 && notationIssues(events, ts).length === 0;
}

// --- Timing --------------------------------------------------------------------------------------------

/** Seconds per tick at `bpm` beats a minute, where the beat is the meter's (a dotted quarter in 6/8). */
export function secondsPerTick(ts: TimeSignature, bpm: number): number {
  return 60 / bpm / beatTicksOf(ts);
}

/** Notes to play: start and length in seconds, with ties joined and rests left out. */
export function rhythmTiming(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  bpm: number,
): { index: number; start: number; length: number }[] {
  const spt = secondsPerTick(ts, bpm);
  return soundingNotes(events, ts).map((n) => ({
    index: n.index,
    start: n.start * spt,
    length: n.length * spt,
  }));
}
