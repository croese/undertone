import { parseProgression } from '../../engine/progression';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { type ChromaticData, chromaticGenerator, type ChromaticParams } from './chromatic';

const gen = chromaticGenerator;
const many = (raw: Record<string, unknown>, mode: 'read' | 'write' | 'hear' | 'play', n = 120) => {
  const params = gen.parse(raw);
  const rng = createRng(19);
  return Array.from({ length: n }, () => gen.generate(rng, params, mode));
};
const choiceIds = (q: Question<ChromaticData>) =>
  q.input.kind === 'choice' ? q.input.options.map((o) => o.id) : [];

describe('chromatic chord questions (book ch. 19–21)', () => {
  it('asks a borrowed chord only in a key where it is borrowed', () => {
    for (const q of many({ chords: ['iv', '♭VI'], keyModes: ['major', 'minor'] }, 'read')) {
      expect(q.data.key.mode).toBe('major');
      expect(q.data.analysis.chromatic).toBe('mixture');
      expect(choiceIds(q)).toContain(q.data.numeral);
    }
  });

  it('by ear, asks any choice, the diatonic ones compared too, all in one progression', () => {
    const qs = many({ chords: ['iv'], compare: ['IV'], keyModes: ['major'] }, 'hear');
    expect(new Set(qs.map((q) => q.data.numeral))).toEqual(new Set(['iv', 'IV']));
    for (const q of qs) {
      expect(choiceIds(q)).toEqual(['iv', 'IV']);
      expect(q.data.progression.map((n, i) => (i === q.data.at ? '?' : n))).toEqual([
        'I',
        '?',
        'V',
        'I',
      ]);
      expect(q.data.heard).toHaveLength(4);
    }
  });

  it("resolves an augmented sixth through I⁶₄, and doesn't ask EnGer+6 by ear (it sounds like Ger+6)", () => {
    const qs = many({ chords: ['Ger+6', 'EnGer+6', 'It+6'], keyModes: ['major'] }, 'hear');
    for (const q of qs) {
      expect(q.data.progression.slice(2)).toEqual(['I6/4', 'V', 'I']);
      expect(choiceIds(q)).not.toContain('EnGer+6');
    }
    const read = many({ chords: ['EnGer+6'], keyModes: ['major', 'minor'] }, 'read', 20);
    expect(read.every((q) => q.data.key.mode === 'major')).toBe(true);
  });

  it('hears the Picardy third at the end of a minor progression, against i', () => {
    for (const q of many({ chords: ['I'], compare: ['i'], keyModes: ['minor'] }, 'hear', 30)) {
      expect(choiceIds(q)).toEqual(['I', 'i']);
      expect(q.data.at).toBe(3);
      const p = parseProgression(q.data.progression.join(' '), q.data.key);
      expect(p.ok && p.chords.at(-1)?.analysis.text).toBe(q.data.numeral);
    }
  });

  it('explains a wrong answer by family, and what to listen for', () => {
    const [q] = many({ chords: ['Ger+6'], compare: ['V7/V'], keyModes: ['minor'] }, 'read', 1);
    const wrong = gen.check(q as Question<ChromaticData>, { kind: 'choice', id: 'V7/V' });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback.message).toMatch(/an augmented sixth chord, not a secondary dominant/);
    expect(wrong.confusion).toEqual({ topic: 'chromatic', expected: 'Ger+6', given: 'V7/V' });
    const heard = many({ chords: ['It+6', 'Ger+6'], keyModes: ['minor'] }, 'hear', 40).find(
      (x) => x.data.numeral === 'It+6',
    ) as Question<ChromaticData>;
    expect(gen.check(heard, { kind: 'choice', id: 'Ger+6' }).feedback.message).toMatch(
      /sounds exactly like a dominant seventh/,
    );
  });

  it('focuses on two chords mixed up', () => {
    const params = gen.parse({ chords: ['It+6', 'Fr+6', 'Ger+6'] });
    expect(
      gen.focus?.(params, { topic: 'chromatic', expected: 'Ger+6', given: 'Fr+6' }),
    ).toMatchObject({ chords: ['Ger+6', 'Fr+6'], compare: [] });
    expect(
      gen.focus?.(params, { topic: 'chromatic', expected: 'Ger+6', given: 'V7/V' }),
    ).toMatchObject({ chords: ['Ger+6'], compare: ['V7/V'] });
  });

  it('rejects settings with no chromatic chord', () => {
    const params = gen.parse({ chords: ['IV'], keyModes: ['major'] });
    expect(() => gen.generate(createRng(1), params, 'read')).toThrow(/No chromatic chord fits/);
  });

  it('hears ♭VII and vii°7 against the key’s own dominant chords, all between two tonics', () => {
    const qs = many(
      { chords: ['♭VII', 'vii°7'], compare: ['V', 'viiø7'], keyModes: ['major'] },
      'hear',
    );
    for (const q of qs) {
      expect(q.data.progression.filter((_, i) => i !== q.data.at)).toEqual(['I', 'I']);
      expect(choiceIds(q).length).toBeGreaterThanOrEqual(2);
    }
  });
});

// One test per drill (like drills.test.ts), so none runs long under coverage.
describe.each(DRILLS.filter((d) => d.generator.id === 'chromatic').map((d) => [d.id, d] as const))(
  '%s: at least two choices',
  (_, drill) => {
    it('in every tier, read and by ear, over many seeds', () => {
      for (const [t, tier] of drill.tiers.entries()) {
        const params = tier.params as ChromaticParams;
        for (const mode of drill.modes.filter((m) => m === 'read' || m === 'hear')) {
          const rng = createRng(t + 1);
          for (let i = 0; i < 80; i++) {
            const q = gen.generate(rng, params, mode);
            expect(
              choiceIds(q).length,
              `tier ${String(t)} ${mode}: ${q.data.progression.join(' ')}`,
            ).toBeGreaterThanOrEqual(2);
            expect(choiceIds(q)).toContain(q.data.numeral);
          }
        }
      }
    });
  },
);
