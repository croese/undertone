/**
 * What to play for a rhythm (M5): its notes at a tempo, after an optional count-in bar, with metronome
 * clicks on every beat (the meter's beat: a dotted quarter in 6/8). Pure: AudioService.playTimed plays it, and
 * rhythm questions carry it as their `TimedSound`.
 */
import {
  barTicks,
  beatTicksOf,
  eventsTicks,
  groupStarts,
  meterOf,
  pickupStart,
  type RhythmEvent,
  rhythmTiming,
  secondsPerTick,
  type TimeSignature,
} from './rhythm';

/** A note at a time, in seconds (AudioService.TimedNote has the same shape). */
export interface TimedNote {
  midis: number[];
  start: number;
  length: number;
  /** 1–127; 90 if not given (M8c: dynamics). */
  velocity?: number;
  /**
   * What plays it (M8c): the piano (the default), the drum kit (`midis` are General MIDI drum notes), or a lead
   * synth, a different timbre from the piano.
   */
  voice?: SoundVoice;
}

export type SoundVoice = 'piano' | 'drums' | 'lead';

/** A metronome click (AudioService.Click has the same shape). */
export interface Click {
  at: number;
  level: 'bar' | 'beat' | 'division';
}

/** A rhythm with no pitches is played on this note (C5: clear on the piano, above most melodies). */
export const RHYTHM_MIDI = 72;

export interface RhythmPlayback {
  notes: TimedNote[];
  clicks: Click[];
  /** Seconds until the rhythm itself starts (the count-in). */
  offset: number;
  /** Total length in seconds. */
  seconds: number;
}

/** Long–short eighths: the second half of each beat starts two thirds of the way through it. `t` is in beats. */
function swung(t: number): number {
  const beat = Math.floor(t + 1e-9);
  const within = t - beat;
  return beat + (within <= 0.5 ? (within * 4) / 3 : 2 / 3 + ((within - 0.5) * 2) / 3);
}

/** Louder and softer than an unmarked note (90), so accents stand out on the piano. */
const ACCENTED = 118;
const UNACCENTED = 62;

export interface RhythmPlaybackOptions {
  pitches?: readonly (readonly number[])[];
  countIn?: boolean;
  clicks?: boolean;
  /** Length in ticks of the notes before the first full bar. The count-in then runs on until they start. */
  pickup?: number;
  /** Notes to stress, by index; the others are played softer. */
  accents?: readonly number[];
  /** Play the eighths long–short, as in jazz. For simple meters. */
  swing?: boolean;
}

/** In an uneven bar (`groups`), `bpm` counts the bottom number's notes, and the first of each group clicks louder. */
export function rhythmPlayback(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  bpm: number,
  {
    pitches = [],
    countIn = true,
    clicks = true,
    pickup = 0,
    accents = [],
    swing = false,
  }: RhythmPlaybackOptions = {},
): RhythmPlayback {
  const beatSeconds = 60 / bpm;
  const beatsPerBar = meterOf(ts)?.beatsPerBar ?? ts.beats;
  const barSeconds = barTicks(ts) * secondsPerTick(ts, bpm);
  // A pickup starts part-way through a bar: count that far into it too, or the first click wouldn't be a "1".
  const offset = (countIn ? barSeconds : 0) + pickupStart(ts, pickup) * secondsPerTick(ts, bpm);
  const length = eventsTicks(events, ts) * secondsPerTick(ts, bpm);
  const place = (seconds: number) => (swing ? swung(seconds / beatSeconds) * beatSeconds : seconds);
  const notes = rhythmTiming(events, ts, bpm).map((n) => {
    const start = place(offset + n.start);
    return {
      midis: [...(pitches[n.index] ?? [RHYTHM_MIDI])],
      start,
      length: swing ? place(offset + n.start + n.length) - start : n.length,
      ...(accents.length > 0
        ? { velocity: accents.includes(n.index) ? ACCENTED : UNACCENTED }
        : {}),
    };
  });
  const groups = groupStarts(ts)?.map((t) => t / beatTicksOf(ts));
  const beats = Math.ceil((clicks ? offset + length : countIn ? offset : 0) / beatSeconds - 1e-9);
  const clickList: Click[] = Array.from({ length: beats }, (_, i) => ({
    at: i * beatSeconds,
    level:
      i % beatsPerBar === 0
        ? 'bar'
        : groups && !groups.includes(i % beatsPerBar)
          ? 'division'
          : 'beat',
  }));
  return { notes, clicks: clickList, offset, seconds: offset + length };
}
