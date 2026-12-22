import { createRng } from '../framework/rng';
import { markingGenerator as gen } from './marking';

const GROUPS = ['dynamics', 'articulation', 'tempo', 'structure'];
const ask = (groups: string[], seed: number) =>
  gen.generate(createRng(seed), gen.parse({ groups }), 'read');
/** The question about this marking, from the first seed that asks it. */
function about(item: string, groups: string[]) {
  for (let s = 0; s < 500; s++) {
    const q = ask(groups, s);
    if (q.data.item === item) return q;
  }
  throw new Error(`never asked: ${item}`);
}

describe('marking questions', () => {
  it('needs at least one group', () => {
    expect(() => gen.parse({ groups: [] })).toThrow();
    expect(() => gen.parse({ groups: ['pedal'] })).toThrow();
  });

  it.each(GROUPS)('offers four different meanings, one of them right (%s)', (group) => {
    for (let seed = 0; seed < 200; seed++) {
      const q = ask([group], seed);
      const options = q.input.kind === 'choice' ? q.input.options : [];
      expect(options, q.id).toHaveLength(4);
      expect(new Set(options.map((o) => o.label)).size).toBe(options.length);
      expect(options.filter((o) => o.id === q.data.item)).toHaveLength(1);
      expect(gen.check(q, gen.solve(q)).correct).toBe(true);
    }
  });

  it('never offers two meanings that overlap', () => {
    const pairs = [
      ['accent', 'marcato'],
      ['slur', 'tenuto'],
      ['breath', 'caesura'],
      ['adagio', 'largo'],
      ['allegro', 'presto'],
    ];
    for (let seed = 0; seed < 300; seed++) {
      const q = ask(GROUPS, seed);
      const ids = q.input.kind === 'choice' ? q.input.options.map((o) => o.id) : [];
      for (const pair of pairs)
        expect(
          pair.every((i) => ids.includes(i)),
          ids.join(),
        ).toBe(false);
    }
  });

  it('fills up the articulation questions with a hairpin, which overlaps with none of them', () => {
    for (const groups of [['articulation'], GROUPS])
      for (const item of ['staccato', 'slur', 'tenuto', 'accent', 'marcato']) {
        const q = about(item, groups);
        const ids = q.input.kind === 'choice' ? q.input.options.map((o) => o.id) : [];
        expect(ids.filter((i) => ['cresc', 'dim'].includes(i))).toHaveLength(1);
      }
  });

  it('shows the marking on the staff, and says what each sign means after a wrong answer', () => {
    const q = about('staccato', ['articulation']);
    expect(q.prompt.staff?.rhythm?.markings).toContain('0:staccato');
    const wrong = gen.check(q, { kind: 'choice', id: 'slur' });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toBe(
      'This is staccato: play the notes short and separate. “Join the notes smoothly, with no gaps” would be a slur.',
    );
    expect(wrong.confusion).toEqual({ topic: 'marking', expected: 'staccato', given: 'a slur' });
  });

  it('plays the notes as marked: Presto is faster than Largo, and a repeat comes twice', () => {
    const notes = (item: string, group: string) => {
      const q = about(item, [group]);
      return gen.check(q, gen.solve(q)).feedback.timed?.notes ?? [];
    };
    expect(notes('presto', 'tempo')[3]?.start).toBeLessThan(notes('largo', 'tempo')[3]?.start ?? 0);
    expect(notes('repeat', 'structure')).toHaveLength(8);
  });

  it('rejects answer kinds it does not ask for', () => {
    expect(() => gen.check(ask(['tempo'], 1), { kind: 'notes', midis: [60] })).toThrow();
  });
});
