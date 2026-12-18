import { ALTERATIONS, exactReadings } from '../../engine/motive';
import { parseMelody } from '../../engine/melody';
import { createRng } from '../framework/rng';
import type { Answer } from '../framework/types';
import { motive } from '../motives';
import { motiveGenerator } from './motive';

const params = (alterations: string[], extra: Record<string, unknown> = {}) =>
  motiveGenerator.parse({ alterations, ...extra });

describe('melodic alterations: the drill', () => {
  it('rejects unknown motives and single-choice tiers', () => {
    expect(() => motiveGenerator.parse({ motives: ['nope'] })).toThrow(/nope/);
    expect(() => motiveGenerator.parse({ alterations: ['inversion'] })).toThrow();
  });

  it.each(ALTERATIONS.map((a) => [a]))('read: a %s reads as that alteration only', (a) => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = motiveGenerator.generate(createRng(seed), params([a, 'transposed']), 'read');
      const m = motive(q.data.motive);
      if (!m) throw new Error('no motive');
      const v = parseMelody(q.data.variant);
      const readings = exactReadings(m.notes, v, m.key);
      const exact = ['transposed', 'inversion', 'retrograde', 'augmentation', 'diminution'];
      expect(readings).toEqual(exact.includes(q.data.alteration) ? [q.data.alteration] : []);
      expect(motiveGenerator.check(q, motiveGenerator.solve(q)).correct).toBe(true);
    }
  });

  it('read: two staves, and the feedback explains', () => {
    const q = motiveGenerator.generate(createRng(1), params(['inversion', 'retrograde']), 'read');
    expect(q.prompt.staff?.lines?.map((l) => l.name)).toEqual(['Motive', 'Later']);
    const wrongId = q.data.alteration === 'inversion' ? 'retrograde' : 'inversion';
    const r = motiveGenerator.check(q, { kind: 'choice', id: wrongId });
    expect(r.correct).toBe(false);
    expect(r.confusion?.topic).toBe('motive');
  });

  it('write: only the exact alterations, from the given note, at any octave', () => {
    const p = params([...ALTERATIONS]);
    for (let seed = 1; seed <= 20; seed++) {
      const q = motiveGenerator.generate(createRng(seed), p, 'write');
      expect(['inversion', 'retrograde', 'augmentation', 'diminution']).toContain(
        q.data.alteration,
      );
      const solved = motiveGenerator.solve(q);
      if (solved.kind !== 'melody') throw new Error('not a melody');
      const lower: Answer = {
        ...solved,
        columns: solved.columns.map((c) => c.map((p) => ({ ...p, octave: p.octave - 1 }))),
      };
      expect(motiveGenerator.check(q, lower).correct).toBe(true);
    }
  });

  it('write: marks wrong notes and a wrong rhythm', () => {
    const q = motiveGenerator.generate(
      createRng(3),
      params(['augmentation', 'transposed']),
      'write',
    );
    const solved = motiveGenerator.solve(q);
    if (solved.kind !== 'melody') throw new Error('not a melody');
    const first = solved.columns[0]?.[0];
    if (!first) throw new Error('no note');
    const wrongNote: Answer = {
      ...solved,
      columns: [
        [{ ...first, letter: first.letter === 'C' ? 'D' : 'C' }],
        ...solved.columns.slice(1),
      ],
    };
    const r = motiveGenerator.check(q, wrongNote);
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/1 note is not the augmentation's/);
    expect(r.feedback.given?.lines?.[0]?.notes[0]?.mark).toBe('wrong');
    const halved: Answer = {
      ...solved,
      events: solved.events.map((e) => ({
        ...e,
        duration: { ...e.duration, value: 'q' as const },
      })),
    };
    expect(motiveGenerator.check(q, halved).feedback.message).toMatch(/every value doubled/);
  });

  it('moves motives to other keys with maxKeyAccidentals', () => {
    const p = params([...ALTERATIONS], { maxKeyAccidentals: 2 });
    const moved = Array.from({ length: 30 }, (_, i) =>
      motiveGenerator.generate(createRng(i + 1), p, 'read'),
    ).filter((q) => q.data.signature !== undefined);
    expect(moved.length).toBeGreaterThan(10);
  });
});
