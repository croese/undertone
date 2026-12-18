/**
 * Following playback on a timeline (M8b, the annotated playback engine; DECISIONS "M8b decisions").
 *
 * `usePlayback` plays timed notes and keeps the moment they start, from `AudioService.playTimed`'s `onStart`
 * (on the `performance.now()` clock, whichever route the sound takes: built in or MIDI out). `usePlayhead` turns
 * that moment into the beat sounding now, once an animation frame, with the engine's `beatAt`: no timers per
 * span, nothing booked on Tone.js, so the timeline can't drift from the audio clock.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import type { TimedNote } from '../../../engine/rhythmPlayback';
import { beatAt, type Timeline } from '../../../engine/timeline';

/** The notes sounding in [from, to) seconds, cut to it and moved to start at 0. */
export function clip(notes: readonly TimedNote[], from: number, to: number): TimedNote[] {
  const eps = 1e-6;
  return notes.flatMap((n) => {
    const start = Math.max(n.start, from);
    const end = Math.min(n.start + n.length, to);
    // A note held into the window from before it isn't struck again.
    if (end - start <= eps || n.start < from - eps) return [];
    return [{ ...n, start: start - from, length: end - start }];
  });
}

export function usePlayback() {
  const { audio } = useServices();
  /** When time 0 of the piece is (or would have been) heard, and when the sound played ends: performance ms. */
  const [span, setSpan] = useState<{ origin: number; until: number } | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setSpan(null);
  }, []);
  /**
   * Play the notes, or only those sounding in [from, to) seconds (a section of the piece): the window starts at
   * once, and `origin` is set as if the whole piece had started `from` seconds earlier, so a timeline of the
   * whole piece follows it.
   */
  const play = useCallback(
    (notes: readonly TimedNote[], window: { from?: number; to?: number } = {}) => {
      stopRef.current?.();
      setSpan(null);
      const { from = 0, to = Infinity } = window;
      const clipped = clip(notes, from, to);
      const length = Math.max(0, ...clipped.map((n) => n.start + n.length));
      stopRef.current = audio.playTimed(clipped, [], {
        onStart: (ms) => {
          setSpan({ origin: ms - from * 1000, until: ms + length * 1000 });
        },
      });
    },
    [audio],
  );
  useEffect(
    () => () => {
      stopRef.current?.();
    },
    [],
  );
  return { play, stop, origin: span?.origin ?? null, until: span?.until ?? null };
}

/**
 * The beat sounding now, given when playback started (`origin`, performance ms), or null when nothing of the
 * timeline is sounding. `now` is injectable for tests.
 */
export function usePlayhead(
  timeline: Pick<Timeline, 'length' | 'secondsPerBeat'> | undefined,
  origin: number | null,
  {
    until = null,
    now = () => performance.now(),
  }: {
    /** When the sound ends (performance ms), if before the timeline does: a section played alone. */
    until?: number | null;
    now?: () => number;
  } = {},
): number | null {
  // The beat, kept with the playback it belongs to: a stale one (stopped, or another start) reads as null.
  const [state, setState] = useState<{ origin: number; beat: number | null } | null>(null);
  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  });
  useEffect(() => {
    if (origin === null || !timeline) return;
    let frame = 0;
    const tick = () => {
      const t = nowRef.current();
      const seconds = (t - origin) / 1000;
      const beat =
        until !== null && t >= until
          ? null
          : seconds < 0
            ? 0
            : beatAt({ rows: [], beatsPerBar: 4, ...timeline }, seconds);
      setState({ origin, beat });
      // Before the start, keep waiting; after the end, stop.
      if (beat !== null) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [origin, until, timeline]);
  return origin !== null && timeline && state?.origin === origin ? state.beat : null;
}
