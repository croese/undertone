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
    expect(hear.prompt.timeline?.rows.map((r) => r.name)).toEqual(['Bars']);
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

  it('hear: the prompt looks the same for every pattern, over a given progression and key', () => {
    // What a heard question shows: its text and its timeline's rows, labels, details and spans in beats.
    const shown = (q: ReturnType<typeof textureGenerator.generate>) => ({
      text: q.prompt.text,
      staff: q.prompt.staff,
      grid: q.prompt.grid,
      length: q.prompt.timeline?.length,
      rows: q.prompt.timeline?.rows.map((r) => ({
        name: r.name,
        spans: r.spans.map((x) => [x.start, x.end, x.label, x.detail]),
      })),
    });
    const seen = new Map<string, Map<string, string>>();
    for (let seed = 1; seed <= 600; seed++) {
      const q = textureGenerator.generate(createRng(seed), all, 'hear');
      const where = `${q.data.progression} ${String(q.data.signature)}`;
      const byPattern = seen.get(where) ?? new Map<string, string>();
      byPattern.set(q.data.pattern, JSON.stringify(shown(q)));
      seen.set(where, byPattern);
    }
    // Some progression and key heard with the chorale and others, so the test compares something.
    expect([...seen.values()].some((m) => m.has('chorale') && m.size > 2)).toBe(true);
    for (const [where, byPattern] of seen) expect(new Set(byPattern.values()).size, where).toBe(1);
    // Numbered bars, no chords: not in the labels, the details or "now playing".
    const q = textureGenerator.generate(createRng(1), all, 'hear');
    expect(q.prompt.timeline?.rows[0]?.spans.map((x) => x.detail ?? x.label)).toEqual([
      'Bar 1',
      'Bar 2',
      'Bar 3',
      'Bar 4',
    ]);
  });

  it('feedback: the chords, the chorale with two a bar', () => {
    const p = textureGenerator.parse({ patterns: ['chorale', 'quarters'] });
    for (let seed = 1; seed <= 20; seed++) {
      const q = textureGenerator.generate(createRng(seed), p, 'hear');
      const r = textureGenerator.check(q, textureGenerator.solve(q));
      expect(r.feedback.timeline?.rows[0]?.name).toBe('Chords');
      expect(r.feedback.timeline?.rows[0]?.spans).toHaveLength(
        q.data.pattern === 'chorale' ? 8 : 4,
      );
    }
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
