/// <reference types="node" />
/** The numbers in the ch. 33 lessons (M9c): every example and table says what the engine finds. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePitch, pitchClass } from '../engine/pitch';
import {
  familiarName,
  findPrimeForm,
  formatOperation,
  formatPrime,
  formatSet,
  formatVector,
  intervalVector,
  normalForm,
  operateOnSet,
  operationsBetween,
  orderings,
  SET_CLASSES,
  setClassByForte,
  setClassOf,
} from '../engine/setTheory';

const lesson = (id: string) =>
  readFileSync(join(process.cwd(), 'src/content/lessons/ch33', `${id}.mdx`), 'utf8');
const all = [
  'set-theory-introduction',
  'normal-form',
  'prime-form',
  'interval-vector',
  'forte-numbers',
  'set-transposition',
  'set-inversion',
].map(lesson);
const numbers = (t: string) => t.split(/,\s*/).map(Number);

/** An example's columns as pitch classes, with their labels. */
function example(text: string): { pcs: number[]; label: string }[] {
  const tag = /<Example notes="([^"]+)" labels="([^"]+)"/.exec(text);
  const labels = tag?.[2]?.split('|') ?? [];
  return (tag?.[1]?.split(' ') ?? []).map((c, i) => ({
    pcs: c.split('+').map((n) => pitchClass(parsePitch(n))),
    label: labels[i] ?? '',
  }));
}

describe('set theory lessons', () => {
  it('every set in square brackets is in normal form, but the one shown as the loser of a tie', () => {
    const sets = all.flatMap((t) => [...t.matchAll(/\[(\d+(?:, \d+)+)\]/g)].map((m) => m[1] ?? ''));
    expect(sets.length).toBeGreaterThan(15);
    for (const s of sets)
      if (s !== '8, 9, 2, 3') expect(formatSet(normalForm(numbers(s)))).toBe(`[${s}]`);
  });

  it('every prime form is one', () => {
    const forms = all.flatMap((t) => [...t.matchAll(/\((0[0-9TE]{2,})\)/g)].map((m) => m[1]));
    const known = new Set(SET_CLASSES.map((c) => formatPrime(c.prime)));
    expect(forms.length).toBeGreaterThan(8);
    // Forte's own form for 5–20, quoted as different.
    for (const f of forms) if (f !== '01378') expect(known).toContain(`(${f ?? ''})`);
  });

  it('normal form: the table of spans, and the two ties', () => {
    const rows = [...lesson('normal-form').matchAll(/^\| ([\d, ]+) \| \**(\d+)\** \|$/gm)];
    expect(rows.map((r) => [numbers(r[1] ?? ''), Number(r[2])])).toEqual(
      orderings([0, 6, 9, 11]).map((o) => [o.pcs, o.sizes.at(-1)]),
    );
    expect(normalForm([0, 6, 9, 11])).toEqual([6, 9, 11, 0]);
    expect(orderings([4, 8, 0, 1]).filter((o) => o.sizes.at(-1) === 8)).toHaveLength(2);
  });

  it('prime form: the worked example, and three members of (014)', () => {
    expect(findPrimeForm([6, 9, 10])).toMatchObject({
      zeroed: [0, 3, 4],
      invertedZeroed: [0, 1, 4],
      from: 'inversion',
    });
    for (const { pcs, label } of example(lesson('prime-form'))) {
      expect(lesson('prime-form')).toContain(`${label} is ${formatSet(normalForm(pcs))}`);
      expect(formatPrime(findPrimeForm(pcs).prime)).toBe('(014)');
    }
  });

  it('interval vectors', () => {
    expect(formatVector(intervalVector([5, 7, 8, 0]))).toBe('111120');
    expect(formatVector(intervalVector([0, 2, 4, 5, 7, 9, 11]))).toBe('254361');
    for (const { pcs, label } of example(lesson('interval-vector')))
      expect(formatVector(intervalVector(pcs))).toBe(label);
  });

  it('the vector counts the notes a transposition keeps', () => {
    for (const { prime, vector } of SET_CLASSES)
      for (let n = 1; n <= 6; n++) {
        const kept = operateOnSet(prime, { invert: false, n }).filter((p) => prime.includes(p));
        expect(kept.length).toBe((vector[n - 1] ?? 0) * (n === 6 ? 2 : 1));
      }
  });

  it('Forte numbers', () => {
    expect(setClassOf([0, 1, 4])?.forte).toBe('3–3');
    expect(formatPrime(setClassByForte('5–20')?.prime ?? [])).toBe('(01568)');
    const names = ['5–35', '7–35'].map((f) => {
      const c = setClassByForte(f);
      return c && familiarName(c);
    });
    expect(names.join()).toMatch(/pentatonic.*major scale/);
    const z = example(lesson('forte-numbers'));
    expect(z.map(({ pcs }) => setClassOf(pcs)?.forte)).toEqual(['4–Z15', '4–Z29']);
    expect(z.map(({ pcs }) => formatPrime(setClassOf(pcs)?.prime ?? []))).toEqual(
      z.map((x) => x.label),
    );
  });

  it('operations', () => {
    const between = (a: number[], b: number[]) => operationsBetween(a, b).map(formatOperation);
    expect(between([2, 3, 7], [7, 8, 0])).toEqual(['T₅']);
    expect(between([10, 11, 2, 5], [1, 2, 5, 8])).toEqual(['T₃']);
    expect(between([1, 3, 4], [1, 2, 4])).toEqual(['T₅I']);
    expect(between([2, 3, 7], [1, 5, 6])).toEqual(['T₈I']);
    expect(between([0, 2, 4], [0, 2, 4])).toEqual(['T₀', 'T₄I']);
    for (const id of ['set-transposition', 'set-inversion'])
      for (const { pcs, label } of example(lesson(id))) expect(pcs).toEqual([Number(label)]);
  });
});
