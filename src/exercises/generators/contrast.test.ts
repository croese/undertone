import { describe, expect, it } from 'vitest';
import { changedElements, ELEMENTS, flip } from '../contrast';
import { createRng } from '../framework/rng';
import { contrastGenerator } from './contrast';

describe('contrast between sections: the drill', () => {
  const all = contrastGenerator.parse({
    elements: [...ELEMENTS],
    varied: true,
    maxKeyAccidentals: 3,
  });

  it('changes exactly the element it asks about, and checks its own answers', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 140; seed++) {
      const q = contrastGenerator.generate(createRng(seed), all, 'hear');
      expect(changedElements(q.data.first, flip(q.data.first, q.data.element))).toEqual([
        q.data.element,
      ]);
      const a = contrastGenerator.solve(q);
      if (a.kind !== 'choice') throw new Error('not a choice');
      seen.add(a.id);
      expect(contrastGenerator.check(q, a).correct).toBe(true);
      // The prompt's timeline doesn't say what the sections are like.
      for (const s of q.prompt.timeline?.rows[0]?.spans ?? [])
        expect(s.detail).toMatch(/^Section \d$/);
    }
    for (const e of ELEMENTS) expect(seen).toContain(e);
  });

  it('says what changed and what stayed, and focuses a confusion', () => {
    const p = contrastGenerator.parse({ elements: ['dynamics', 'register'] });
    const q = contrastGenerator.generate(createRng(3), p, 'hear');
    const wrong = q.data.element === 'dynamics' ? 'register' : 'dynamics';
    const r = contrastGenerator.check(q, { kind: 'choice', id: wrong });
    expect(r.feedback.message).toMatch(/in the first section, .* in the second/);
    expect(r.feedback.message).toMatch(/is the same in both/);
    expect(r.feedback.timeline?.rows[0]?.spans[1]?.detail).toMatch(/Section 2: /);
    if (!r.confusion) throw new Error('no confusion');
    expect(contrastGenerator.focus?.(p, r.confusion)?.elements.sort()).toEqual(
      ['dynamics', 'register'].sort(),
    );
  });
});
