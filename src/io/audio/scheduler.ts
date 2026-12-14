/**
 * Lookahead scheduling for timed playback (M5: rhythms and the metronome).
 *
 * JavaScript timers can fire tens of milliseconds late, which you can hear in a rhythm. The audio clock
 * can't be late: a note booked at audio time t starts exactly then. So a timer wakes every `intervalMs`
 * and books every event due within the next `lookahead` seconds, at its exact audio time ("A Tale of Two
 * Clocks", Chris Wilson, web.dev). Events come from an iterator, so a metronome can run forever, and
 * stopping just stops booking (anything already booked is at most `lookahead` ahead; the caller silences it).
 */

export interface TimedEvent {
  /** Seconds after the start. Events must come in order. */
  at: number;
  /** Book the event at `time` on the audio clock. */
  run: (time: number) => void;
}

export interface SchedulerTimers {
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
}

const browserTimers: SchedulerTimers = {
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: (id) => {
    globalThis.clearInterval(id as ReturnType<typeof setInterval>);
  },
};

export interface ScheduleOptions {
  /** Audio clock in seconds. */
  clock: () => number;
  /** Seconds between now and the first event's time 0 (time to book it). */
  delay?: number;
  lookahead?: number;
  intervalMs?: number;
  timers?: SchedulerTimers;
  /** Called once every event has been booked (not when stopped early). */
  onDone?: () => void;
}

/**
 * Book `events` on the audio clock. Returns the audio time of 0 and a `stop` function. The first events
 * are booked straight away, so a short rhythm needs no timer at all.
 */
export function schedule(
  events: Iterable<TimedEvent>,
  {
    clock,
    delay = 0.1,
    lookahead = 0.12,
    intervalMs = 25,
    timers = browserTimers,
    onDone,
  }: ScheduleOptions,
): { origin: number; stop: () => void } {
  const origin = clock() + delay;
  const iterator = events[Symbol.iterator]();
  let next = iterator.next();
  let id: unknown = null;
  const state = { stopped: false };
  const stop = () => {
    state.stopped = true;
    if (id !== null) timers.clearInterval(id);
    id = null;
  };
  const book = () => {
    const horizon = clock() + lookahead;
    while (!state.stopped && !next.done && origin + next.value.at <= horizon) {
      next.value.run(origin + next.value.at);
      next = iterator.next();
    }
    if (next.done) {
      stop();
      onDone?.();
    }
  };
  book();
  if (!state.stopped) id = timers.setInterval(book, intervalMs);
  return { origin, stop };
}

/** Metronome clicks forever: `beatsPerBar` beats a bar, the first accented, each split into `subdivisions`. */
export function* metronomeClicks(
  bpm: number,
  beatsPerBar: number,
  subdivisions = 1,
): Generator<{ at: number; level: 'bar' | 'beat' | 'division' }, never> {
  const step = 60 / bpm / subdivisions;
  for (let i = 0; ; i++) {
    const level =
      i % (beatsPerBar * subdivisions) === 0 ? 'bar' : i % subdivisions === 0 ? 'beat' : 'division';
    yield { at: i * step, level };
  }
}
