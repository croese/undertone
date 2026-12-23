import { intervalBetween } from '../../engine/interval';
import { parsePitch, staffStep } from '../../engine/pitch';
import { drillById } from '../drills';
import { createRng } from '../framework/rng';
import type { Mode, Question } from '../framework/types';
import { type IntervalSizeData, intervalSizeGenerator as gen } from './intervalSize';

const tiers = drillById('intervals.size')?.tiers ?? [];
const many = (params: unknown, mode: Mode) =>
  Array.from({ length: 300 }, (_, seed) => gen.generate(createRng(seed), gen.parse(params), mode));

function asked(start: string, end: string, clef = 'treble' as const): Question<IntervalSizeData> {
  const [a, b] = [parsePitch(start), parsePitch(end)];
  const size = Math.abs(staffStep(a) - staffStep(b)) + 1;
  const direction = staffStep(b) >= staffStep(a) ? 'up' : 'down';
  return {
    id: 'x',
    generator: 'intervalSize',
    mode: 'write',
    prompt: { text: '' },
    input: { kind: 'staff', clef, given: [], maxColumns: 2, maxNotesPerColumn: 1 },
    data: { start: a, end: b, size, direction, clef, together: false, choices: [size] },
  };
}
const write = (q: Question<IntervalSizeData>, ...notes: string[]) =>
  gen.check(q, { kind: 'staff', columns: notes.map((n) => [parsePitch(n)]) });
const say = (q: Question<IntervalSizeData>, id: string) => gen.check(q, { kind: 'choice', id });

describe('interval sizes (ch. 5.1)', () => {
  it.each(['read', 'write'] as const)(
    'asks each level what it says, and solves it (%s)',
    (mode) => {
      expect(tiers).toHaveLength(3);
      tiers.forEach((tier, t) => {
        const sizes = new Set<number>();
        for (const q of many(tier.params, mode)) {
          const { start, end, size } = q.data;
          sizes.add(size);
          expect(intervalBetween(start, end).number, q.id).toBe(size);
          if (t === 0) expect([start.accidental, end.accidental]).toEqual([0, 0]);
          expect(gen.check(q, gen.solve(q)).correct, q.id).toBe(true);
          // A unison's two notes would look like one if they were together.
          if (size === 1) expect(q.data.together).toBe(false);
        }
        expect(Math.min(...sizes)).toBe(t === 2 ? 8 : 1);
        expect(Math.max(...sizes)).toBe(t === 2 ? 13 : 8);
      });
    },
  );

  it('gives sizes up to an octave the number key of their size', () => {
    const [q] = many({}, 'read');
    expect(q?.input.kind === 'choice' && q.input.options.map((o) => o.label)).toEqual([
      'Unison',
      '2nd',
      '3rd',
      '4th',
      '5th',
      '6th',
      '7th',
      'Octave',
    ]);
  });

  it('explains by letters, lines and spaces, and by an octave less when it is wide', () => {
    expect(say(asked('E4', 'C5'), '5')).toMatchObject({
      correct: false,
      feedback: {
        message:
          "It's a 6th, not a 5th. E4–C5: E F G A B C = 6 letter names → a 6th. One note is on a line and one in a space, so the size is even.",
      },
      confusion: { topic: 'intervalSize', expected: '6th', given: '5th' },
    });
    expect(say(asked('G4', 'Eb4'), '3').feedback.message).toBe(
      "Yes. E♭4–G4: E F G = 3 letter names → a 3rd. Both notes are on lines, so the size is odd. Sharps and flats don't change the size.",
    );
    expect(say(asked('C4', 'E5'), '10').feedback.message).toContain(
      'an octave and a 3rd. Add 7 to the small size: 3 + 7 = 10, a 10th.',
    );
    expect(say(asked('A4', 'A4'), '1').feedback.message).toContain("so it's a unison");
  });

  it('accepts any accidental in writing, and says what a wrong note makes', () => {
    const q = asked('D4', 'B4');
    for (const n of ['B4', 'Bb4', 'B#4']) expect(write(q, 'D4', n).correct).toBe(true);
    expect(write(q, 'D4', 'A4')).toMatchObject({
      correct: false,
      confusion: { expected: '6th', given: '5th' },
    });
    expect(write(q, 'D4', 'A4').feedback.message).toMatch(
      /^D4 to A4 is a 5th\. A 6th above D4 is B4\./,
    );
    const below = write(q, 'D4', 'B3');
    expect(below.feedback.message).toMatch(/^B3 is below D4\./);
    expect(below.confusion).toBeUndefined();
    expect(write(q, 'D4').feedback.message).toBe('Keep D4 and write one note after it: B4.');
    expect(write(q, 'E4', 'B4').correct).toBe(false);
  });
});
