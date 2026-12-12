/** Deterministic timers for capture tests: time only moves when the test calls `advance`. */
import type { Timers } from '../io/midi/types';

export function manualTimers(): Timers & { advance: (ms: number) => void; time: number } {
  let id = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  const t = {
    time: 0,
    setTimeout(fn: () => void, ms: number) {
      pending.set(++id, { at: t.time + ms, fn });
      return id;
    },
    clearTimeout(handle: unknown) {
      pending.delete(handle as number);
    },
    now: () => t.time,
    advance(ms: number) {
      const end = t.time + ms;
      for (;;) {
        const next = [...pending.entries()]
          .filter(([, p]) => p.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        pending.delete(next[0]);
        t.time = next[1].at;
        next[1].fn();
      }
      t.time = end;
    },
  };
  return t;
}
