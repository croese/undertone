/**
 * Helpers for the rhythm generators (book ch. 4): random bars built from one-beat "cells", notation for
 * them, and the sound of a rhythm with a count-in.
 */
import { z } from 'zod';
import {
  barTicks,
  beatTicksOf,
  durationName,
  eventsTicks,
  isWellWritten,
  meterOf,
  parseRhythm,
  parseTimeSignature,
  type RhythmEvent,
  scaleRhythm,
  secondsPerTick,
  soundingNotes,
  type TimeSignature,
} from '../../engine/rhythm';
import { rhythmPlayback } from '../../engine/rhythmPlayback';
import { pick, type Rng } from '../framework/rng';
import type { Notation, NotationMark, TimedSound } from '../framework/types';

/** Time signatures the drills use: the book's simple and compound meters (§4.4). */
export const DRILL_SIGNATURES = [
  '2/4',
  '3/4',
  '4/4',
  '2/2',
  '3/2',
  '3/8',
  '6/8',
  '9/8',
  '12/8',
  '6/4',
] as const;

export const signaturesSchema = z.array(z.enum(DRILL_SIGNATURES)).min(1);

/** Rhythm level: 1 quarters and eighths, 2 adds sixteenths, dots and rests, 3 adds tuplets and syncopation. */
export const levelSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1);
export type Level = 1 | 2 | 3;

/** A cell: a rhythm `beats` beats long, written for a quarter beat (simple) or dotted quarter (compound). */
interface Cell {
  text: string;
  beats: number;
  level: Level;
}

const SIMPLE_CELLS: Cell[] = [
  { text: 'q', beats: 1, level: 1 },
  { text: '8 8', beats: 1, level: 1 },
  { text: 'h', beats: 2, level: 1 },
  { text: 'rq', beats: 1, level: 2 },
  { text: '16 16 16 16', beats: 1, level: 2 },
  { text: '8. 16', beats: 1, level: 2 },
  { text: '8 16 16', beats: 1, level: 2 },
  { text: '16 16 8', beats: 1, level: 2 },
  { text: 'r8 8', beats: 1, level: 2 },
  { text: 'q. 8', beats: 2, level: 2 },
  { text: 'h.', beats: 3, level: 2 },
  { text: '3[8 8 8]', beats: 1, level: 3 },
  { text: '8 q 8', beats: 2, level: 3 },
  { text: '16 8 16', beats: 1, level: 3 },
];

const COMPOUND_CELLS: Cell[] = [
  { text: 'q.', beats: 1, level: 1 },
  { text: '8 8 8', beats: 1, level: 1 },
  { text: 'q 8', beats: 1, level: 1 },
  { text: 'h.', beats: 2, level: 1 },
  { text: '8 q', beats: 1, level: 2 },
  { text: 'r8 8 8', beats: 1, level: 2 },
  { text: '16 16 8 8', beats: 1, level: 2 },
  { text: '8 16 16 8', beats: 1, level: 2 },
  { text: 'rq.', beats: 1, level: 2 },
  { text: '2[8 8]', beats: 1, level: 3 },
  { text: '8. 16 8', beats: 1, level: 3 },
];

/** How many doublings the time signature's beat is from a quarter (simple) or dotted quarter (compound). */
function scaleSteps(ts: TimeSignature): number {
  const meter = meterOf(ts);
  const unit = meter?.kind === 'compound' ? ts.unit / 2 : ts.unit;
  return Math.round(Math.log2(4 / unit));
}

export function signature(text: string): TimeSignature {
  return parseTimeSignature(text);
}

/** One cell's events in a time signature. */
export function cellEvents(text: string, ts: TimeSignature): RhythmEvent[] {
  return scaleRhythm(parseRhythm(text), scaleSteps(ts));
}

/** The cells (in a time signature's note values) up to a level. */
export function cellsFor(
  ts: TimeSignature,
  level: Level,
): { events: RhythmEvent[]; beats: number }[] {
  const meter = meterOf(ts);
  const pool = meter?.kind === 'compound' ? COMPOUND_CELLS : SIMPLE_CELLS;
  return pool
    .filter((c) => c.level <= level)
    .map((c) => ({ events: cellEvents(c.text, ts), beats: c.beats }));
}

/** `beats` beats of random cells (not checked: the caller checks the whole rhythm). */
export function randomBeats(
  rng: Rng,
  ts: TimeSignature,
  level: Level,
  beats: number,
): RhythmEvent[] {
  const cells = cellsFor(ts, level);
  const events: RhythmEvent[] = [];
  let left = beats;
  while (left > 0) {
    const cell = pick(
      rng,
      cells.filter((c) => c.beats <= left),
    );
    events.push(...cell.events);
    left -= cell.beats;
  }
  return events;
}

/**
 * A random rhythm of `bars` bars, written correctly (§4.6), that starts with a note and has at least one
 * division (so a compound meter sounds compound). Retries until it is.
 */
export function randomBars(rng: Rng, ts: TimeSignature, level: Level, bars = 1): RhythmEvent[] {
  const meter = meterOf(ts);
  if (!meter) throw new Error(`No meter for ${String(ts.beats)}/${String(ts.unit)}`);
  for (let attempt = 0; attempt < 200; attempt++) {
    const events = Array.from({ length: bars }, () =>
      randomBeats(rng, ts, level, meter.beatsPerBar),
    ).flat();
    const divided = events.some((e) => e.duration.value !== meter.beat.value || e.duration.tuplet);
    if (!events[0]?.rest && divided && isWellWritten(events, ts)) return events;
  }
  throw new Error('No rhythm found');
}

/** Onsets of the sounding notes, as a key: two rhythms with the same key sound alike. */
export function soundKey(events: readonly RhythmEvent[]): string {
  return soundingNotes(events)
    .map((n) => n.start)
    .join(',');
}

/** The rhythm on a one-line staff. `marks` mark single columns (index → mark). */
export function rhythmNotation(
  events: readonly RhythmEvent[],
  ts: TimeSignature | undefined,
  {
    marks = new Map<number, NotationMark>(),
    mark,
    beams,
    hideTimeSignature = false,
  }: {
    marks?: ReadonlyMap<number, NotationMark>;
    mark?: NotationMark;
    beams?: number[][];
    hideTimeSignature?: boolean;
  } = {},
): Notation {
  return {
    clef: 'treble',
    columns: events.map((e, i) => {
      const m = marks.get(i) ?? mark;
      return {
        notes: [],
        duration: e.duration,
        ...(e.rest ? { rest: true } : {}),
        ...(e.tie ? { tie: true } : {}),
        ...(m ? { mark: m } : {}),
      };
    }),
    rhythm: {
      ...(ts ? { timeSignature: ts } : {}),
      rhythmOnly: true,
      ...(beams ? { beams } : {}),
      ...(hideTimeSignature ? { hideTimeSignature: true } : {}),
    },
  };
}

/** A low note on each downbeat lets the ear find the bar. */
const DOWNBEAT_MIDI = 48;

/**
 * The rhythm played with a count-in bar and clicks. With `downbeats`, no clicks: a low note on every bar's
 * first beat instead, so the meter has to be heard from the rhythm (meter by ear, §4.4).
 */
export function rhythmSound(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  bpm: number,
  { downbeats = false }: { downbeats?: boolean } = {},
): TimedSound {
  if (!downbeats) {
    const p = rhythmPlayback(events, ts, bpm);
    return { notes: p.notes, clicks: p.clicks };
  }
  const p = rhythmPlayback(events, ts, bpm, { countIn: false, clicks: false });
  const bar = barTicks(ts);
  const spt = secondsPerTick(ts, bpm);
  const barCount = Math.ceil(eventsTicks(events, ts) / bar);
  const bass = Array.from({ length: barCount }, (_, b) => ({
    midis: [DOWNBEAT_MIDI],
    start: b * bar * spt,
    length: Math.min(bar * spt, 1),
  }));
  return { notes: [...bass, ...p.notes].sort((a, b) => a.start - b.start) };
}

const COUNTS = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** "quarter note, two eighth notes, eighth rest" — a rhythm read out, for screen readers and feedback. */
export function describeEvents(events: readonly RhythmEvent[]): string {
  const names = events.map((e) => durationName(e.duration, e.rest) + (e.tie ? ' tied to' : ''));
  const out: string[] = [];
  for (let i = 0; i < names.length;) {
    let n = 1;
    while (names[i + n] === names[i] && !names[i]?.endsWith('tied to')) n++;
    const name = names[i] ?? '';
    out.push(n === 1 ? name : `${COUNTS[n] ?? String(n)} ${name.replace(/(note|rest)$/, '$1s')}`);
    i += n;
  }
  return out.join(', ');
}

/**
 * Where a moment (in ticks) falls, for feedback: "beat 3", "after beat 2", with "bar 2, " in front when
 * the rhythm is longer than a bar.
 */
export function positionText(ticks: number, ts: TimeSignature, multiBar: boolean): string {
  const bar = barTicks(ts);
  const beat = beatTicksOf(ts);
  const inBar = ticks % bar;
  const beatNumber = String(Math.floor(inBar / beat) + 1);
  const where = inBar % beat === 0 ? `beat ${beatNumber}` : `after beat ${beatNumber}`;
  return multiBar ? `bar ${String(Math.floor(ticks / bar) + 1)}, ${where}` : where;
}

/** `positionText` after a preposition: "on beat 3", "after beat 2", "in bar 2, beat 1". */
export function atPosition(ticks: number, ts: TimeSignature, multiBar: boolean): string {
  const where = positionText(ticks, ts, multiBar);
  if (where.startsWith('bar')) return `in ${where}`;
  return where.startsWith('after') ? where : `on ${where}`;
}
