/**
 * One tapping run (M5b): play the clicks (a count-in bar, and the beats if given), collect taps on Space or
 * any piano key (MIDI keyboard, on-screen piano, computer keys), and hand back their times once the rhythm's
 * time is up.
 *
 * Clocks: key and MIDI events carry `performance.now()` timestamps, and AudioService.playTimed says when its
 * time 0 is heard on that clock (`onStart`), so a tap's time in the rhythm is (tap − origin) − countIn. The
 * caller takes off the calibrated latency (drills) or measures it (calibration).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import type { Click } from '../../../engine/rhythmPlayback';

export type TapPhase = 'idle' | 'countIn' | 'tapping';

export interface TapRunSpec {
  clicks: readonly Click[];
  /** Seconds from the first click to where the taps are timed from. */
  countIn: number;
  /** Seconds after that to keep collecting. */
  length: number;
  /** Taps earlier than this (seconds, relative to the rhythm's start) are ignored: tapping along to the count-in. */
  ignoreBefore?: number;
}

interface Run {
  /** When the first click is heard (performance.now() ms), once playback has started. */
  origin: number | null;
  taps: number[];
  stop: () => void;
  timers: ReturnType<typeof setTimeout>[];
}

/** If playback hasn't started this long after Start, sound isn't working. */
const START_TIMEOUT_MS = 3000;

export function useTapRun(
  spec: TapRunSpec,
  onDone: (times: number[]) => void,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const { audio, midi } = useServices();
  const [phase, setPhase] = useState<TapPhase>('idle');
  const [taps, setTaps] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<Run | null>(null);
  const onDoneRef = useRef(onDone);
  const specRef = useRef(spec);
  useLayoutEffect(() => {
    onDoneRef.current = onDone;
    specRef.current = spec;
  });

  const cancel = useCallback(() => {
    const r = run.current;
    if (!r) return;
    r.stop();
    for (const t of r.timers) clearTimeout(t);
    run.current = null;
    setPhase('idle');
  }, []);

  const finish = useCallback(() => {
    const r = run.current;
    if (!r || r.origin === null) return;
    const { countIn, ignoreBefore = -Infinity } = specRef.current;
    const origin = r.origin;
    const times = r.taps.map((t) => (t - origin) / 1000 - countIn).filter((t) => t >= ignoreBefore);
    cancel();
    onDoneRef.current(times);
  }, [cancel]);

  const start = useCallback(() => {
    if (run.current) return;
    setError(null);
    setTaps(0);
    setPhase('countIn');
    const { clicks, countIn, length } = specRef.current;
    const r: Run = {
      origin: null,
      taps: [],
      stop: () => undefined,
      timers: [],
    };
    run.current = r;
    r.timers.push(
      setTimeout(() => {
        if (run.current === r && r.origin === null) {
          cancel();
          setError('The clicks didn’t start: check that sound is on, then try again.');
        }
      }, START_TIMEOUT_MS),
    );
    r.stop = audio.playTimed([], [...clicks], {
      onStart: (origin) => {
        if (run.current !== r) return;
        r.origin = origin;
        const now = performance.now();
        r.timers.push(
          setTimeout(
            () => {
              if (run.current === r) setPhase('tapping');
            },
            Math.max(0, origin + countIn * 1000 - now),
          ),
          setTimeout(finish, Math.max(0, origin + (countIn + length) * 1000 - now)),
        );
      },
    });
  }, [audio, cancel, finish]);

  // Taps: Space (captured before buttons see it) and every note-on, from any input.
  useEffect(() => {
    if (!enabled) return;
    const tap = (time: number) => {
      const r = run.current;
      if (!r) {
        start();
        return;
      }
      r.taps.push(time);
      setTaps(r.taps.length);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) tap(e.timeStamp);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    const unsubscribe = midi.subscribe((event) => {
      if (event.type === 'noteOn') tap(event.time);
    });
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      unsubscribe();
    };
  }, [enabled, midi, start]);

  // Stop the clicks when leaving.
  useEffect(() => cancel, [cancel]);

  return { phase, taps, error, start, cancel };
}
