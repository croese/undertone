import {
  formatInterval,
  intervalBetween,
  invertInterval,
  parseInterval,
} from '../../engine/interval';
import { parsePitch } from '../../engine/pitch';
import { drillById } from '../drills';
import { createRng } from '../framework/rng';
import type { Mode, Question } from '../framework/types';
import { type IntervalInversionData, intervalInversionGenerator as gen } from './intervalInversion';

const tiers = drillById('intervals.inversion')?.tiers ?? [];
const many = (params: unknown, mode: Mode) =>
  Array.from({ length: 300 }, (_, seed) => gen.generate(createRng(seed), gen.parse(params), mode));

function asked(low: string, high: string, keep: 'low' | 'high'): Question<IntervalInversionData> {
  const [a, b] = [parsePitch(low), parsePitch(high)];
  return {
    id: 'x',
    generator: 'intervalInversion',
    mode: 'write',
    prompt: { text: '' },
    input: { kind: 'staff', clef: 'treble', given: [], maxColumns: 2, maxNotesPerColumn: 1 },
    data: { interval: intervalBetween(a, b), low: a, high: b, keep, clef: 'treble', choices: [] },
  };
}
const write = (q: Question<IntervalInversionData>, ...notes: string[]) =>
  gen.check(q, { kind: 'staff', columns: notes.map((n) => [parsePitch(n)]) });
const say = (q: Question<IntervalInversionData>, id: string) =>
  gen.check(q, { kind: 'choice', id });

describe('inverting intervals (ch. 5.4)', () => {
  it.each(['read', 'write'] as const)('asks and solves every level (%s)', (mode) => {
    expect(tiers).toHaveLength(3);
    for (const tier of tiers)
      for (const q of many(tier.params, mode)) {
        const { low, high, interval, choices } = q.data;
        expect(intervalBetween(low, high)).toEqual(interval);
        const answer = gen.solve(q);
        expect(gen.check(q, answer).correct, q.id).toBe(true);
        if (mode === 'read') {
          const names = choices.map(formatInterval);
          expect(new Set(names).size).toBe(4);
          expect(names).toContain(formatInterval(invertInterval(interval)));
        } else if (answer.kind === 'staff') {
          const [a, b] = answer.columns.flat();
          if (a && b) expect(intervalBetween(a, b)).toEqual(invertInterval(interval));
          expect([1, 8]).not.toContain(interval.number);
        }
      }
  });

  it('offers the usual slips: the quality not flipped, and sizes added up to 8 or 10', () => {
    const asked = many(tiers[0]?.params, 'read').filter(
      (x) => formatInterval(x.data.interval) === 'M3',
    );
    expect(asked[0]?.prompt.text).toBe('This is a major 3rd. What does it invert to?');
    expect(new Set(asked.map((q) => q.data.choices.map(formatInterval).join(' ')))).toEqual(
      // The last two: a wrong size in both qualities, so that the size offered twice isn't always right.
      new Set(['M3 P5 m6 M6', 'M3 m6 M6 m7', 'M3 m6 m7 M7', 'm2 M2 M3 m6']),
    );
  });

  it('always offers the interval itself, and four choices in a targeted drill too', () => {
    for (const params of [...tiers.map((t) => t.params), { intervals: ['P4', 'P5'] }])
      for (const { data } of many(params, 'read')) {
        const names = data.choices.map(formatInterval);
        expect(names).toContain(formatInterval(data.interval));
        expect(new Set(names).size).toBe(4);
      }
  });

  it("doesn't give the size away by its place among the choices", () => {
    for (const tier of tiers) {
      const questions = Array.from({ length: 2000 }, (_, seed) =>
        gen.generate(createRng(seed), gen.parse(tier.params), 'read'),
      );
      // Leave out the interval asked about, then take the largest (or smallest) size.
      const share = (extreme: (...sizes: number[]) => number) =>
        questions.filter(({ data }) => {
          const asked = formatInterval(data.interval);
          const others = data.choices.filter((c) => formatInterval(c) !== asked);
          return extreme(...others.map((c) => c.number)) === invertInterval(data.interval).number;
        }).length / questions.length;
      expect(share(Math.max), tier.label).toBeLessThan(0.54);
      expect(share(Math.min), tier.label).toBeLessThan(0.54);
    }
  });

  it("doesn't give the size away by offering it in two qualities", () => {
    for (const tier of tiers) {
      const pairs = Array.from({ length: 2000 }, (_, seed) =>
        gen.generate(createRng(seed), gen.parse(tier.params), 'read'),
      ).flatMap(({ data }) => {
        // Leave out the interval asked about, then take the only size offered twice, if there is one.
        const asked = formatInterval(data.interval);
        const sizes = data.choices.filter((c) => formatInterval(c) !== asked).map((c) => c.number);
        const twice = sizes.filter((n, i) => sizes.indexOf(n) !== i);
        return twice.length === 1 ? [twice[0] === invertInterval(data.interval).number] : [];
      });
      // Of the questions that have such a size, so it's no better a guess when it's there.
      expect(pairs.length, tier.label).toBeGreaterThan(1000);
      const right = pairs.filter(Boolean).length / pairs.length;
      expect(right, tier.label).toBeLessThan(0.55);
      expect(right, tier.label).toBeGreaterThan(0.45);
    }
  });

  it('explains the two rules, and names the slip', () => {
    const rule =
      'Sizes add up to 9 (3 + 6), and major turns into minor: a major 3rd inverts to a minor 6th.';
    const q = asked('C4', 'E4', 'high');
    expect(say(q, 'm6').feedback.message).toBe(`Yes. ${rule}`);
    expect(say(q, 'M6')).toMatchObject({
      feedback: {
        message: `It's a minor 6th, not a major 6th. The size is right, but not the quality. ${rule}`,
      },
      confusion: { topic: 'intervalInversion', expected: 'm6', given: 'M6' },
    });
    expect(say(q, 'P5').feedback.message).toContain('add up to 8, but');
    expect(say(q, 'm7').feedback.message).toContain('add up to 10, one too many.');
    expect(say(q, 'M3').feedback.message).toContain("That's the interval you started with.");
    expect(say(asked('F4', 'B4', 'high'), '°5').feedback.message).toContain(
      'an augmented 4th inverts to a diminished 5th',
    );
  });

  it('checks the note moved by an octave, up or down', () => {
    const up = asked('C#4', 'E4', 'high');
    expect(write(up, 'E4', 'C#5').correct).toBe(true);
    expect(write(asked('C5', 'E5', 'low'), 'C5', 'E4').correct).toBe(true);
    expect(write(up, 'E4', 'C#4').feedback.message).toMatch(
      /^That's the interval you started with\. Move C♯4 up an octave, to C♯5\./,
    );
    expect(write(up, 'E4', 'C5')).toMatchObject({ confusion: { expected: 'M6', given: 'm6' } });
    expect(write(up, 'E4', 'C5').feedback.message).toMatch(/^Keep the accidental/);
    expect(write(up, 'E4', 'D5').feedback.message).toMatch(/^The other note is C♯5, not D5\./);
    expect(write(up, 'C#4', 'E4').feedback.message).toMatch(/^Keep E4 and write one note after it/);
  });

  it('focuses on the two intervals whose inversions were mixed up', () => {
    const params = gen.parse(tiers[0]?.params);
    const focused = gen.focus?.(params, {
      topic: 'intervalInversion',
      expected: 'm6',
      given: 'M6',
    });
    expect(focused?.intervals).toEqual(['M3', 'm3']);
    for (const q of many(focused, 'write'))
      expect(['M3', 'm3'].map((t) => formatInterval(parseInterval(t)))).toContain(
        formatInterval(q.data.interval),
      );
  });
});
