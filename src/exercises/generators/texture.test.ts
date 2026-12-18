import { describe, expect, it } from 'vitest';
import { ACCOMPANIMENT_IDS } from '../../engine/texture';
import { createRng } from '../framework/rng';
import { textureGenerator } from './texture';

describe('accompaniment patterns: the drill', () => {
  const all = textureGenerator.parse({ patterns: [...ACCOMPANIMENT_IDS], maxKeyAccidentals: 3 });

  it('asks every pattern, read and hear, and checks its own answers', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 240; seed++) {
      const mode = seed % 2 ? 'read' : 'hear';
      const q = textureGenerator.generate(createRng(seed), all, mode);
      const a = textureGenerator.solve(q);
      if (a.kind !== 'choice') throw new Error('not a choice');
      seen.add(a.id);
      expect(textureGenerator.check(q, a).correct).toBe(true);
    }
    for (const id of ACCOMPANIMENT_IDS) expect(seen).toContain(id);
  });

  it('read: staves and a grid; hear: neither, only the chords', () => {
    const read = textureGenerator.generate(createRng(2), all, 'read');
    expect(read.prompt.staff?.lines?.length).toBeGreaterThan(0);
    expect(read.prompt.grid?.rows.length).toBeGreaterThan(0);
    const hear = textureGenerator.generate(createRng(2), all, 'hear');
    expect(hear.prompt.staff).toBeUndefined();
    expect(hear.prompt.grid).toBeUndefined();
    expect(hear.prompt.timeline?.rows.map((r) => r.name)).toEqual(['Chords']);
    expect(hear.prompt.text).not.toMatch(new RegExp(hear.data.pattern, 'i'));
  });

  it('explains a wrong answer by both patterns, and focuses the confusion', () => {
    const p = textureGenerator.parse({ patterns: ['alberti', 'arpeggios'] });
    const q = textureGenerator.generate(createRng(5), p, 'hear');
    const wrong = q.data.pattern === 'alberti' ? 'arpeggios' : 'alberti';
    const r = textureGenerator.check(q, { kind: 'choice', id: wrong });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/would be different/);
    expect(r.feedback.grid?.rows.length).toBeGreaterThan(0);
    if (!r.confusion) throw new Error('no confusion');
    expect(textureGenerator.focus?.(all, r.confusion)?.patterns.sort()).toEqual(
      ['alberti', 'arpeggios'].sort(),
    );
  });
});
