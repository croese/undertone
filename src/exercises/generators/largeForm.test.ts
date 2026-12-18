import { describe, expect, it } from 'vitest';
import { classifyLargeForm, LARGE_FORMS } from '../../engine/form';
import { C_MAJOR } from '../../engine/key';
import { createRng } from '../framework/rng';
import { buildForm, formProblems, largeSections } from '../forms';
import { largeFormGenerator, randomLargeForm } from './largeForm';

const gen = largeFormGenerator;

describe('sonata and rondo forms: the drill', () => {
  const all = gen.parse({ kinds: ['form', 'key'], maxKeyAccidentals: 3 });

  it('checks its own answers, across seeds and modes, and asks every answer', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const mode = seed % 2 ? 'read' : 'hear';
      const q = gen.generate(createRng(seed), all, mode);
      const a = gen.solve(q);
      if (a.kind !== 'choice') throw new Error('not a choice');
      seen.add(`${q.data.kind}:${a.id}`);
      expect(gen.check(q, a).correct).toBe(true);
    }
    for (const f of LARGE_FORMS) expect(seen).toContain(`form:${f}`);
    for (const k of ['V', 'IV', 'vi']) expect(seen).toContain(`key:${k}`);
  }, 30_000);

  it('builds random miniatures of every form that the engine reads as that form', () => {
    const rng = createRng(11);
    for (const form of LARGE_FORMS) {
      let good = 0;
      for (let i = 0; i < 30; i++) {
        const p = buildForm(randomLargeForm(rng, form), C_MAJOR);
        if (classifyLargeForm(largeSections(p)) === form && formProblems(p).length === 0) good++;
      }
      expect(good, form).toBeGreaterThan(3);
    }
  });

  it('read: a plan of themes and keys; hear: large sections numbered; never the form’s name', () => {
    const p = gen.parse({});
    for (let seed = 1; seed <= 30; seed++) {
      const read = gen.generate(createRng(seed), p, 'read');
      expect(read.prompt.timeline?.rows.map((r) => r.name)).toEqual(['Sections', 'Keys']);
      expect(read.prompt.timeline?.rows[0]?.spans[0]?.label).toBe('A');
      const hear = gen.generate(createRng(seed), p, 'hear');
      expect(hear.prompt.timeline?.rows.map((r) => r.name)).toEqual(['Sections']);
      expect(hear.prompt.timeline?.rows[0]?.spans.map((s) => s.label)[0]).toBe('1');
      for (const q of [read, hear])
        expect(JSON.stringify(q.prompt.timeline) + q.prompt.text).not.toMatch(
          /rondo|sonata|sonatina|Refrain|Episode|Exposition|Recapitulation/i,
        );
    }
  });

  it('asks the key of a theme or episode away from the tonic', () => {
    const p = gen.parse({ kinds: ['key'] });
    for (let seed = 1; seed <= 30; seed++) {
      const q = gen.generate(createRng(seed), p, 'hear');
      expect(q.prompt.timeline?.rows[0]?.spans.map((s) => s.label)[0]).toBe('1 (the tonic)');
      expect(q.prompt.timeline?.rows[0]?.spans).toHaveLength(2);
      const read = gen.generate(createRng(seed), p, 'read');
      expect(read.prompt.staff?.lines).toBeDefined();
      expect(JSON.stringify(read.prompt.staff?.lines)).not.toMatch(/:\s|major|minor/);
      const r = gen.check(q, gen.solve(q));
      expect(r.feedback.message).toMatch(/is in .* \((V|IV|vi)\) of /);
    }
  });

  it('explains the form and focuses a confusion', () => {
    const p = gen.parse({ forms: ['sonata', 'sonataRondo'] });
    const q = gen.generate(createRng(2), p, 'read');
    const a = gen.solve(q);
    if (a.kind !== 'choice') throw new Error('not a choice');
    const wrong = a.id === 'sonata' ? 'sonataRondo' : 'sonata';
    const r = gen.check(q, { kind: 'choice', id: wrong });
    expect(r.feedback.message).toMatch(/A B (Dev A B|A Dev A B A)/);
    expect(r.feedback.timeline?.rows.map((x) => x.name)).toEqual(['Sections', 'Form', 'Keys']);
    if (!r.confusion) throw new Error('no confusion');
    expect(gen.focus?.(p, r.confusion)?.forms.sort()).toEqual(['sonata', 'sonataRondo']);
  });
});
