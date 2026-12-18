import { describe, expect, it } from 'vitest';
import { ACCOMPANIMENT_IDS, ACCOMPANIMENTS } from '../../engine/texture';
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

  it('read: no name on the staff or the grid gives the pattern away', () => {
    // Every label each pattern's read prompt shows: the text, the grid's rows, the staff's parts and their labels.
    const labels = new Map<string, Set<string>>();
    for (let seed = 1; seed <= 400; seed++) {
      const q = textureGenerator.generate(createRng(seed), all, 'read');
      const shown = [
        q.prompt.text,
        ...(q.prompt.grid?.rows.map((r) => r.name) ?? []),
        ...(q.prompt.staff?.lines ?? []).flatMap((l) => [
          l.name,
          ...l.notes.flatMap((n) => [n.above ?? '', n.below ?? '']),
        ]),
      ].filter(Boolean);
      for (const label of shown) {
        // Neither the pattern's name nor a word only its name has.
        expect(label).not.toContain(ACCOMPANIMENTS[q.data.pattern].name);
        expect(label).not.toMatch(
          /Alberti|Arpeggio|Chorale|Clave|clave|Polka|Reggae|Barbara|Side stick/,
        );
        if (!label.startsWith('An accompaniment in'))
          labels.set(label, (labels.get(label) ?? new Set()).add(q.data.pattern));
      }
    }
    expect(labels.size).toBeGreaterThan(3);
    // A name shown for only one pattern would identify it.
    for (const [label, patterns] of labels)
      expect(patterns.size, `"${label}" only on ${[...patterns].join()}`).toBeGreaterThan(1);
  });

  it('feedback names the parts as the lessons do', () => {
    const p = textureGenerator.parse({ patterns: ['alberti', 'arpeggios'] });
    const q = textureGenerator.generate(createRng(3), p, 'read');
    expect(q.prompt.grid?.rows.map((r) => r.name)).toEqual(['Broken chord']);
    const a = textureGenerator.solve(q);
    const fb = textureGenerator.check(q, a).feedback;
    expect(fb.grid?.rows.map((r) => r.name)).toEqual([
      q.data.pattern === 'alberti' ? 'Alberti bass' : 'Arpeggio',
    ]);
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
