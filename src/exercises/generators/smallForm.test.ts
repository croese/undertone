import { describe, expect, it } from 'vitest';
import { classifySmallForm, SMALL_FORMS } from '../../engine/form';
import { C_MAJOR } from '../../engine/key';
import { createRng } from '../framework/rng';
import { buildForm, formProblems, formSections } from '../forms';
import { randomSmallForm, smallFormGenerator } from './smallForm';

const gen = smallFormGenerator;

describe('binary and ternary forms: the drill', () => {
  const all = gen.parse({ kinds: ['type', 'continuity', 'principle'], maxKeyAccidentals: 3 });

  it('checks its own answers, across seeds and modes, and asks every answer', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      const mode = seed % 2 ? 'read' : 'hear';
      const q = gen.generate(createRng(seed), all, mode);
      const a = gen.solve(q);
      if (a.kind !== 'choice') throw new Error('not a choice');
      seen.add(`${q.data.kind}:${a.id}`);
      expect(gen.check(q, a).correct).toBe(true);
      expect(q.prompt.timeline).toBeDefined();
      expect(!!q.prompt.staff).toBe(mode === 'read');
    }
    for (const f of SMALL_FORMS) expect(seen).toContain(`type:${f}`);
    for (const id of [
      'continuity:sectional',
      'continuity:continuous',
      'principle:yes',
      'principle:no',
    ])
      expect(seen).toContain(id);
  }, 30_000);

  it('builds random pieces of every form that the engine reads as that form', () => {
    const rng = createRng(7);
    for (const form of SMALL_FORMS) {
      let good = 0;
      for (let i = 0; i < 40; i++) {
        const end =
          form === 'balancedBinary' ? 'dominant' : (['tonic', 'dominant', 'half'] as const)[i % 3];
        const p = buildForm(randomSmallForm(rng, form, end ?? 'tonic'), C_MAJOR);
        if (classifySmallForm(formSections(p)) === form && formProblems(p).length === 0) good++;
      }
      // Most tries work, so generating is quick.
      expect(good, form).toBeGreaterThan(10);
    }
  });

  it('never names a section, a cadence or the form in a prompt', () => {
    for (const mode of ['read', 'hear'] as const)
      for (let seed = 1; seed <= 40; seed++) {
        const q = gen.generate(createRng(seed), all, mode);
        const shown = JSON.stringify([q.prompt.timeline, q.prompt.staff?.lines]);
        expect(shown).not.toMatch(/\b(PAC|IAC|HC)\b|binary|ternary|Minuet/i);
        expect(q.prompt.text).not.toMatch(
          /rounded|balanced|simple|ternary|sectional,|continuous,/i,
        );
        expect(q.prompt.timeline?.rows.map((r) => r.name)).toEqual([
          q.data.kind === 'type' ? 'Phrases' : 'Sections',
        ]);
      }
  });

  it('can’t give the form away by the shape of its prompt: every form looks the same until answered (PR 23 review)', () => {
    const type = gen.parse({ kinds: ['type'], maxKeyAccidentals: 3 });
    for (const mode of ['read', 'hear'] as const) {
      const shapes = new Map<string, Set<string>>();
      for (let seed = 1; seed <= 60; seed++) {
        const q = gen.generate(createRng(seed), type, mode);
        const a = gen.solve(q);
        if (a.kind !== 'choice') throw new Error('not a choice');
        // Rows, spans (where they start and end, labels and details): no sections, repeats or "again".
        const shape = JSON.stringify(
          q.prompt.timeline?.rows.map((r) => [
            r.name,
            r.spans.map((x) => [x.start, x.end, x.label, x.detail]),
          ]),
        );
        expect(shape).not.toMatch(/again|repeat|Section/i);
        const staff = JSON.stringify(q.prompt.staff?.lines ?? []);
        expect(staff).not.toMatch(/‖|again|Section/);
        if (mode === 'read') {
          // What's written over the notes: the phrases numbered in order, the same whatever the form.
          const labels = staff.match(/"above":"[^"]*"/g)?.join(',') ?? '';
          shapes.set(shape + labels, (shapes.get(shape + labels) ?? new Set()).add(a.id));
        } else shapes.set(shape, (shapes.get(shape) ?? new Set()).add(a.id));
      }
      // One shape for all of them, and it was every form.
      expect([...shapes.keys()], mode).toHaveLength(1);
      expect([...shapes.values()][0]?.size, mode).toBe(SMALL_FORMS.length);
    }
  }, 30_000);

  it('explains and names the form in full in the feedback, and focuses a confusion', () => {
    const p = gen.parse({ forms: ['roundedBinary', 'ternary'] });
    const q = gen.generate(createRng(3), p, 'read');
    const a = gen.solve(q);
    if (a.kind !== 'choice') throw new Error('not a choice');
    const wrong = a.id === 'ternary' ? 'roundedBinary' : 'ternary';
    const r = gen.check(q, { kind: 'choice', id: wrong });
    expect(r.feedback.message).toMatch(/In full: .*(rounded binary|ternary)\.$/);
    expect(r.feedback.timeline?.rows.map((x) => x.name)).toEqual(['Sections', 'Phrases', 'Keys']);
    if (!r.confusion) throw new Error('no confusion');
    expect(gen.focus?.(p, r.confusion)?.forms.sort()).toEqual(['roundedBinary', 'ternary']);
  });

  it('asks continuity and the principle only of binary pieces', () => {
    const p = gen.parse({ kinds: ['continuity', 'principle'] });
    for (let seed = 1; seed <= 40; seed++) {
      const q = gen.generate(createRng(seed), p, 'read');
      const sections = formSections(buildForm(q.data.piece, C_MAJOR));
      expect(classifySmallForm(sections)).not.toBe('ternary');
    }
  });
});
