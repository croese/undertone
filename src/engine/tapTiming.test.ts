import { estimateLatency, gradeTaps, tapWindow } from './tapTiming';

describe('tapWindow', () => {
  it('is an eighth of a beat, at least 35 ms', () => {
    expect(tapWindow(0.8)).toBeCloseTo(0.1);
    expect(tapWindow(0.2)).toBeCloseTo(0.035);
  });
});

describe('gradeTaps', () => {
  const beat = 0.5; // 120 bpm: window 62.5 ms
  const onsets = [0, 0.5, 0.75, 1];

  it('accepts taps inside the window', () => {
    const g = gradeTaps(onsets, [0.01, 0.48, 0.79, 1.05], beat);
    expect(g.correct).toBe(true);
    expect(g.matches.map((m) => m.error)).toEqual([
      expect.closeTo(0.01),
      expect.closeTo(-0.02),
      expect.closeTo(0.04),
      expect.closeTo(0.05),
    ]);
    expect(g.extra).toEqual([]);
    expect(g.meanError).toBeCloseTo(0.02);
  });

  it('misses a note tapped too late, and counts that tap as extra', () => {
    const g = gradeTaps(onsets, [0, 0.5, 0.85, 1], beat);
    expect(g.correct).toBe(false);
    expect(g.matches[2]).toEqual({ onset: 0.75, tap: null, error: null });
    expect(g.extra).toEqual([0.85]);
  });

  it('marks missing notes and extra taps', () => {
    const missing = gradeTaps(onsets, [0, 0.5, 1], beat);
    expect(missing.correct).toBe(false);
    expect(missing.matches.filter((m) => m.tap === null)).toHaveLength(1);
    const extra = gradeTaps(onsets, [0, 0.25, 0.5, 0.75, 1], beat);
    expect(extra.correct).toBe(false);
    expect(extra.extra).toEqual([0.25]);
  });

  it('gives each note at most one tap, the closest', () => {
    const g = gradeTaps([0, 1], [-0.03, 0.01, 1], 1);
    expect(g.matches[0]?.tap).toBe(0.01);
    expect(g.extra).toEqual([-0.03]);
  });

  it('is right only with every note hit and nothing extra', () => {
    expect(gradeTaps([], [], beat).correct).toBe(true);
    expect(gradeTaps([0], [], beat).correct).toBe(false);
  });
});

describe('estimateLatency', () => {
  const clicks = Array.from({ length: 12 }, (_, i) => i * 0.6);

  it('is the median offset of taps from their clicks, skipping the first ones', () => {
    // Late by 40 ms, with a little wobble; the first two taps are way off (still finding the beat).
    const taps = clicks.map((c, i) => c + (i < 2 ? 0.2 : 0.04 + (i % 3) * 0.005 - 0.005));
    const est = estimateLatency(clicks, taps, 0.6);
    expect(est?.offsetMs).toBeCloseTo(40, 0);
    expect(est?.spreadMs).toBeLessThan(10);
    expect(est?.count).toBe(10);
  });

  it('handles early taps (negative latency) and ignores stray taps', () => {
    const taps = [...clicks.map((c) => c - 0.02), 0.3 + 0.6 * 5];
    const est = estimateLatency(clicks, taps, 0.6);
    expect(est?.offsetMs).toBeCloseTo(-20, 0);
  });

  it('needs enough taps', () => {
    expect(estimateLatency(clicks, [1.2, 1.8, 2.4], 0.6)).toBeNull();
  });
});
