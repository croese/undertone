import { metronomeClicks, schedule, type SchedulerTimers, type TimedEvent } from './scheduler';

function fakeClock() {
  let now = 10;
  let tick: (() => void) | null = null;
  const timers: SchedulerTimers = {
    setInterval: (fn) => {
      tick = fn;
      return 1;
    },
    clearInterval: () => {
      tick = null;
    },
  };
  return {
    clock: () => now,
    timers,
    advance(seconds: number) {
      now += seconds;
      tick?.();
    },
    get running() {
      return tick !== null;
    },
  };
}

function events(times: number[], booked: number[]): TimedEvent[] {
  return times.map((at) => ({
    at,
    run: (time) => {
      booked.push(time);
    },
  }));
}

describe('schedule', () => {
  it('books events at exact audio times, a lookahead at a time', () => {
    const c = fakeClock();
    const booked: number[] = [];
    let done = false;
    const { origin } = schedule(events([0, 0.5, 1, 1.5], booked), {
      clock: c.clock,
      timers: c.timers,
      onDone: () => {
        done = true;
      },
    });
    expect(origin).toBeCloseTo(10.1);
    expect(booked).toEqual([origin]);
    c.advance(0.5);
    expect(booked).toEqual([origin, origin + 0.5]);
    c.advance(1);
    expect(booked).toEqual([origin, origin + 0.5, origin + 1, origin + 1.5]);
    expect(done).toBe(true);
    expect(c.running).toBe(false);
  });

  it('stops booking when stopped', () => {
    const c = fakeClock();
    const booked: number[] = [];
    const { stop } = schedule(events([0, 1, 2], booked), { clock: c.clock, timers: c.timers });
    stop();
    c.advance(3);
    expect(booked).toHaveLength(1);
    expect(c.running).toBe(false);
  });

  it('runs a metronome forever, accenting each bar', () => {
    const clicks = metronomeClicks(120, 3, 2);
    const first = Array.from({ length: 7 }, () => clicks.next().value);
    expect(first.map((c) => c.level)).toEqual([
      'bar',
      'division',
      'beat',
      'division',
      'beat',
      'division',
      'bar',
    ]);
    expect(first[2]?.at).toBe(0.5);
  });
});
