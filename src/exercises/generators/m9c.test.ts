// The M9c drills: normal and prime form, set classes, and Tn/TnI.
import { describe, expect, it } from 'vitest';
import { pitchClass } from '../../engine/pitch';
import {
  formatPrime,
  formatSet,
  intervalVector,
  normalForm,
  operate,
  operationsBetween,
  primeForm,
  samePcs,
  setClassByForte,
} from '../../engine/setTheory';
import { DRILLS } from '../drills';
import { createRng } from '../framework/rng';
import type { Question } from '../framework/types';
import { pcSetFormGenerator as forms, type PcSetFormData, whyNormal } from './pcSetForm';
import { setClassGenerator as classes, type SetClassData } from './setClass';
import { setOperationGenerator as operations, type SetOperationData } from './setOperation';

const seeds = (n: number) => Array.from({ length: n }, (_, i) => createRng(i + 1));

describe.each(['sets.forms', 'sets.classes', 'sets.operations'])('%s', (id) => {
  it('checks its own answers in every tier and mode, with each answer offered once', () => {
    const drill = DRILLS.find((d) => d.id === id);
    if (!drill) throw new Error('no drill');
    const gen = drill.generator;
    for (const tier of drill.tiers)
      for (const mode of drill.modes)
        for (const rng of seeds(150)) {
          const q = gen.generate(rng, tier.params, mode);
          const a = gen.solve(q);
          const r = gen.check(q, a);
          expect(r.correct, q.id).toBe(true);
          expect(r.feedback.message).toMatch(/^Yes/);
          expect(r.feedback.message).not.toMatch(/undefined|NaN/);
          if (a.kind === 'numbers') {
            if (q.input.kind !== 'numbers') throw new Error('wrong input');
            if (q.input.length !== undefined) expect(a.values).toHaveLength(q.input.length);
            const wrong = gen.check(q, { kind: 'numbers', values: [...a.values.slice(1), 5, 5] });
            expect(wrong.feedback.message).not.toMatch(/undefined|NaN/);
          }
          if (a.kind !== 'choice' || q.input.kind !== 'choice') continue;
          const ids = q.input.options.map((o) => o.id);
          expect(new Set(ids).size, q.id).toBe(ids.length);
          expect(ids.length).toBeGreaterThanOrEqual(4);
          const right = ids.filter((x) => gen.check(q, { kind: 'choice', id: x }).correct);
          expect(right).toEqual([a.id]);
          for (const x of ids.filter((i) => i !== a.id))
            expect(gen.check(q, { kind: 'choice', id: x }).feedback.message).not.toMatch(
              /undefined|NaN/,
            );
        }
  }, 60_000);
});

describe('forms', () => {
  const ask = (a: string, sizes: number[], seed: number) =>
    forms.generate(createRng(seed), forms.parse({ ask: [a], sizes, doubled: true }), 'read');
  const reply = (q: Question<PcSetFormData>, values: number[]) =>
    forms.check(q, { kind: 'numbers', values });

  it('the notes on the staff are the set asked about, readable on the staff', () => {
    for (let s = 1; s <= 400; s++)
      for (const a of ['integers', 'normal', 'prime']) {
        const q = ask(a, [3, 4, 5, 6], s);
        const pcs = q.data.notes.map(pitchClass);
        if (a === 'integers') expect(q.data.values).toEqual(pcs);
        if (a === 'normal') expect(q.data.values).toEqual(normalForm(pcs));
        if (a === 'prime') expect(q.data.values).toEqual(primeForm(pcs));
        // No natural after an accidental on its letter: it would be unclear whether the accidental still held.
        q.data.notes.forEach((n, i) => {
          const before = q.data.notes.slice(0, i).filter((x) => x.letter === n.letter);
          if (n.accidental === 0) expect(before.every((x) => x.accidental === 0)).toBe(true);
        });
      }
  });

  it('never asks for a prime form that depends on the method', () => {
    const asked = new Set(
      Array.from({ length: 1500 }, (_, s) => formatPrime(ask('prime', [5, 6], s).data.values)),
    );
    for (const f of ['(01568)', '(023679)', '(014579)']) expect(asked).not.toContain(f);
    expect(asked.size).toBeGreaterThan(60);
  });

  it('gives a true reason for every set of 3 to 6 notes that ties on its span', () => {
    const above = (o: number[], i: number) => ((((o[i] ?? 0) - (o[0] ?? 0)) % 12) + 12) % 12;
    let checked = 0;
    for (let bits = 1; bits < 4096; bits++) {
      const pcs = Array.from({ length: 12 }, (_, i) => i).filter((i) => (bits >> i) & 1);
      if (pcs.length < 3 || pcs.length > 6) continue;
      const n = normalForm(pcs);
      const last = n.length - 1;
      const rivals = pcs
        .map((_, i) => [...pcs.slice(i), ...pcs.slice(0, i)])
        .filter((o) => o.join() !== n.join() && above(o, last) === above(n, last));
      if (rivals.length === 0) continue;
      const text = whyNormal(pcs);
      for (const o of rivals) {
        const reason = text.split(`${formatSet(o)} `)[1]?.split('. ')[0] ?? '';
        const m =
          /its (next-to-last|\d)\S* note is (\d+) half steps? above the first, against (\d+)/.exec(
            reason,
          );
        if (!m) {
          expect(reason).toContain('just as compact');
          expect(o.map((_, i) => above(o, i))).toEqual(n.map((_, i) => above(n, i)));
          expect(n[0]).toBeLessThan(o[0] ?? 0);
          continue;
        }
        const at = m[1] === 'next-to-last' ? last - 1 : Number(m[1]) - 1;
        expect([above(o, at), above(n, at)], text).toEqual([Number(m[2]), Number(m[3])]);
        expect(above(n, at)).toBeLessThan(above(o, at));
        for (let i = at + 1; i <= last; i++) expect(above(o, i)).toBe(above(n, i));
        expect(reason.includes('ties on the notes')).toBe(at < last - 1);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(whyNormal([11, 0, 4, 5, 7])).toContain(
      '[4, 5, 7, 11, 0] spans 8 too, but its next-to-last note is 7 half steps above the first, against 6.',
    );
  });

  it('says what went wrong', () => {
    const q = forms.generate(createRng(1), forms.parse({ ask: ['normal'], sizes: [3] }), 'read');
    const set: Question<PcSetFormData> = {
      ...q,
      data: {
        ask: 'normal',
        notes: [11, 7, 2, 3].map((pc) => ({
          letter: pc === 11 ? 'B' : pc === 7 ? 'G' : pc === 2 ? 'D' : 'E',
          accidental: pc === 3 ? -1 : 0,
          octave: 4,
        })),
        values: [11, 2, 3, 7],
      },
    };
    const normal = (v: number[]) => reply(set, v);
    expect(normal([11, 2, 3, 7]).feedback.message).toContain(
      '[7, 11, 2, 3] spans 8 too, but its next-to-last note is 7 half steps above the first, against 4.',
    );
    expect(normal([2, 3, 7, 11]).feedback.message).toContain('[2, 3, 7, 11] spans 9 half steps');
    expect(normal([7, 11, 2, 3]).confusion?.given).toBe('The other order in a tie');
    expect(normal([2, 11, 3, 7]).confusion?.given).toBe('Numbers out of order');
    expect(normal([11, 2, 3]).feedback.message).toContain('You left out 7 (G).');
    expect(normal([11, 2, 3, 6, 7]).feedback.message).toContain('6 (F♯ or G♭) isn’t there');
    const prime = (v: number[]) =>
      reply({ ...set, data: { ...set.data, ask: 'prime', values: [0, 1, 4, 8] } }, v);
    expect(prime([0, 1, 4, 8]).correct).toBe(true);
    expect(prime([0, 3, 4, 8]).confusion?.given).toBe('The less compact inversion');
    expect(prime([11, 2, 3, 7]).confusion?.given).toBe('Normal form');
  });
});

describe('set classes', () => {
  it('asks about the set on the staff, and Z partners share its vector', () => {
    for (const rng of seeds(300)) {
      const q = classes.generate(
        rng,
        classes.parse({ ask: ['class', 'z'], sizes: [4, 5, 6] }),
        'read',
      );
      const d: SetClassData = q.data;
      const shown = q.prompt.staff?.columns.flatMap((c) => c.notes.map((n) => pitchClass(n.pitch)));
      expect(samePcs(shown ?? [], d.pcs)).toBe(true);
      const right = setClassByForte(d.forte);
      expect(right?.vector).toEqual(intervalVector(d.pcs));
      expect(right?.prime.join() === primeForm(d.pcs).join()).toBe(d.ask === 'class');
      // The Z in a Forte number would give the answer away.
      if (d.ask === 'z' && q.input.kind === 'choice')
        for (const o of q.input.options) expect(o.label).toMatch(/^\([0-9TE]+\)$/);
    }
  });

  it('asks for Z partners of 4, 5 and 6 notes equally, with the shortcut for six', () => {
    const params = classes.parse({ ask: ['z'], sizes: [4, 5, 6] });
    const counts = { 4: 0, 5: 0, 6: 0 };
    for (const rng of seeds(900)) {
      const q = classes.generate(rng, params, 'read');
      const size = q.data.pcs.length as 4 | 5 | 6;
      counts[size]++;
      const { message } = classes.check(q, classes.solve(q)).feedback;
      expect(message.includes('shortcut')).toBe(size === 6);
    }
    for (const n of Object.values(counts)) expect(n).toBeGreaterThan(250);
  });

  it('checks a vector’s total', () => {
    const q = classes.generate(
      createRng(3),
      classes.parse({ ask: ['vector'], sizes: [4] }),
      'read',
    );
    const r = classes.check(q, { kind: 'numbers', values: [1, 1, 1, 0, 0, 0] });
    expect(r.feedback.message).toContain('4 notes make 6 pairs, so the digits add up to 6');
  });
});

describe('set operations', () => {
  const make = (a: string, mode: 'read' | 'play', seed: number) =>
    operations.generate(createRng(seed), operations.parse({ ask: [a], sizes: [3, 4, 5] }), mode);
  const apply = (d: SetOperationData, invert: boolean, n: number) =>
    d.from.map((p) => operate(p, { invert, n }));

  it('finding n has one answer', () => {
    for (let s = 1; s <= 300; s++) {
      const { data } = make('find', 'read', s);
      expect(operationsBetween(data.from, data.to)).toEqual([data.op]);
    }
  });

  it('takes the notes in any order and octave, played or as numbers', () => {
    const q = make('TI', 'play', 4);
    const midis = [...q.data.to].reverse().map((p, i) => 48 + p + 12 * (i % 3));
    expect(operations.check(q, { kind: 'notes', midis }).correct).toBe(true);
    const r = make('TI', 'read', 4);
    const reversed = [...r.data.to].reverse();
    expect(operations.check(r, { kind: 'numbers', values: reversed }).correct).toBe(true);
    expect(make('find', 'play', 2).data.find).toBe(false);
  });

  it('recognizes common slips', () => {
    const t: Question<SetOperationData> = {
      ...make('T', 'read', 1),
      data: { find: false, from: [1, 2, 4], op: { invert: false, n: 4 }, to: [5, 6, 8] },
    };
    const given = (q: typeof t, values: number[]) =>
      operations.check(q, { kind: 'numbers', values }).confusion?.given;
    expect(given(t, apply(t.data, false, 8))).toBe('Moving down');
    const i = {
      ...t,
      data: { find: false, from: [1, 2, 4], op: { invert: true, n: 3 }, to: [11, 1, 2] },
    };
    expect(given(i, apply(i.data, false, 3))).toBe('Only transposing');
    expect(given(i, apply(i.data, true, 0))).toBe('Only inverting');
    expect(given(i, apply(i.data, true, 9))).toBe('Transposing before inverting');
    expect(given(i, [0, 5, 6])).toBeUndefined();
  });
});
