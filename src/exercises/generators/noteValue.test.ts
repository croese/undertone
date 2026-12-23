import { durationTicks, parseRhythm } from '../../engine/rhythm';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { type NoteValueData, noteValueGenerator as gen } from './noteValue';

const many = (params: object) =>
  Array.from({ length: 300 }, (_, seed) =>
    gen.generate(createRng(seed), gen.parse(params), 'read'),
  );
const ticks = (text = '') => parseRhythm(text).reduce((n, e) => n + durationTicks(e.duration), 0);
const options = (q: Question<NoteValueData>) => (q.input.kind === 'choice' ? q.input.options : []);
const wrong = (q: Question<NoteValueData>) =>
  gen.check(q, { kind: 'choice', id: q.data.choices.find((c) => c !== q.data.answer) ?? '' });
const find = (params: object, shown: string, unit?: string) => {
  const q = many(params).find((x) => x.data.shown === shown && x.data.unit === unit);
  if (!q) throw new Error(`No question shows ${shown}`);
  return q;
};

describe('names, rests and how many fit (ch. 4.2)', () => {
  const ALL = { kinds: ['name', 'rest', 'fit'], rests: true, maxDots: 1, shortest: '32' };

  it('offers four different answers, one of them right, in any place', () => {
    const places = new Set<number>();
    for (const q of many(ALL)) {
      const { kind, answer, choices, shown, unit } = q.data;
      expect(new Set(choices).size, q.id).toBe(4);
      expect(new Set(options(q).map((o) => o.label)).size).toBe(4);
      if (kind !== 'fit') places.add(choices.indexOf(answer));
      if (kind === 'fit') expect(ticks(unit) * Number(answer)).toBe(ticks(shown));
      else expect(ticks(answer)).toBe(ticks(shown));
      if (kind === 'name')
        expect(choices.every((c) => c.startsWith('r') === shown.startsWith('r'))).toBe(true);
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
      expect(wrong(q).correct).toBe(false);
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
  });

  it('leaves out rests, dots and 32nds unless asked for', () => {
    for (const q of many({ kinds: ['name'], maxDots: 0 }))
      expect(q.data.choices.every((c) => ['w', 'h', 'q', '8', '16'].includes(c))).toBe(true);
  });

  it('draws the rests to choose from, and names them only for screen readers', () => {
    const q = find({ kinds: ['rest'] }, 'h');
    expect(q.prompt.text).toBe('Which rest lasts as long as this note?');
    for (const o of options(q)) {
      expect(o.label).toMatch(/^[A-D]$/);
      expect(o.longLabel).toMatch(/^[A-D]: .*rest$/);
      expect(o.staff?.columns[0]?.rest).toBe(true);
    }
    const right = gen.check(q, gen.solve(q));
    expect(right.feedback.message).toBe(
      'Yes. The note is a half note, and each note has a rest of the same name. A half rest is a block that sits on top of a line.',
    );
    expect(right.feedback.answer.columns[0]?.rest).toBe(true);
  });

  it('explains what a value looks like, and how the family of halves works', () => {
    const q = find({ kinds: ['name'], rests: true, maxDots: 0 }, 'rw');
    expect(q.prompt.text).toBe('What is this rest called?');
    expect(gen.check(q, { kind: 'choice', id: 'rh' })).toMatchObject({
      feedback: {
        message:
          "It's a whole rest, not a half rest. A whole rest is a block that hangs down from a line.",
      },
      confusion: { topic: 'noteValue-name', expected: 'whole rest', given: 'half rest' },
    });
    const four = find({ kinds: ['fit'], maxDots: 0 }, 'h', '8');
    expect(four.prompt.text).toBe('How many eighth notes last as long as this note?');
    expect(gen.check(four, gen.solve(four)).feedback.message).toBe(
      'Yes. Each value is half the one before, so a half note lasts as long as 4 eighth notes.',
    );
    expect(gen.check(four, gen.solve(four)).feedback.answer.columns).toHaveLength(4);
    const dotted = find({ kinds: ['fit'], maxDots: 1 }, 'h.', 'q');
    expect(gen.check(dotted, gen.solve(dotted)).feedback.message).toBe(
      'Yes. Without its dot it would last 2, and the dot adds half of that: a dotted half note lasts as long as 3 quarter notes.',
    );
  });
});
