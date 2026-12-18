/**
 * What to play for a rhythm (M5): its notes at a tempo, after an optional count-in bar, with metronome
 * clicks on every beat (the meter's beat: a dotted quarter in 6/8). Pure: AudioService.playTimed plays it, and
 * rhythm questions carry it as their `TimedSound`.
 */
import {
  barTicks,
  eventsTicks,
  meterOf,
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

export function rhythmPlayback(
  events: readonly RhythmEvent[],
  ts: TimeSignature,
  bpm: number,
  {
    pitches = [],
    countIn = true,
    clicks = true,
  }: { pitches?: readonly (readonly number[])[]; countIn?: boolean; clicks?: boolean } = {},
): RhythmPlayback {
  const beatSeconds = 60 / bpm;
  const beatsPerBar = meterOf(ts)?.beatsPerBar ?? ts.beats;
  const barSeconds = barTicks(ts) * secondsPerTick(ts, bpm);
  const offset = countIn ? barSeconds : 0;
  const length = eventsTicks(events, ts) * secondsPerTick(ts, bpm);
  const notes = rhythmTiming(events, ts, bpm).map((n) => ({
    midis: [...(pitches[n.index] ?? [RHYTHM_MIDI])],
    start: offset + n.start,
    length: n.length,
  }));
  const beats = clicks
    ? Math.ceil((offset + length) / beatSeconds - 1e-9)
    : countIn
      ? beatsPerBar
      : 0;
  const clickList: Click[] = Array.from({ length: beats }, (_, i) => ({
    at: i * beatSeconds,
    level: i % beatsPerBar === 0 ? 'bar' : 'beat',
  }));
  return { notes, clicks: clickList, offset, seconds: offset + length };
}
