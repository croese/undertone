// Pitch-class sets (M9c). The book's exercises are in book.test.ts; these test the rules over every set there is.
import { describe, expect, it } from 'vitest';
import { makeChord, type ChordQuality } from './chord';
import { formatPitch, formatPitchName, parsePitchName, pitchClass } from './pitch';
import { scale, type ScaleType } from './scale';
import {
  complement,
  FAMILIAR_CLASSES,
  familiarName,
  findNormalForm,
  findPrimeForm,
  formatOperation,
  formatPrime,
  formatSet,
  formatVector,
  forteOwnForm,
  intervalVector,
  normalForm,
  operate,
  operateOnSet,
  operationsBetween,
  orderings,
  parseSet,
  pcLabel,
  primeForm,
  readSet,
  risingPitches,
  samePcs,
  SET_CLASSES,
  type SetClass,
  setClassByForte,
  setClassOf,
  spellPcs,
  toPcSet,
  zPartner,
} from './setTheory';

/** All 4,095 sets of at least one pitch class. */
const ALL = Array.from({ length: 4095 }, (_, i) =>
  Array.from({ length: 12 }, (_x, pc) => pc).filter((pc) => ((i + 1) >> pc) & 1),
);

/** Forte's method, written from its description: ties go to the notes nearest the first, not nearest the last. */
function forteForm(pcs: readonly number[]): string {
  const best = (set: readonly number[]) =>
    orderings(set)
      .map((o) => [o.sizes.at(-1) ?? 0, ...o.sizes])
      .sort((a, b) => a.map((x, i) => x - (b[i] ?? 0)).find((d) => d !== 0) ?? 0)[0] ?? [];
  const [a, b] = [best(pcs), best(pcs.map((p) => -p))];
  const order = a.map((x, i) => x - (b[i] ?? 0)).find((d) => d !== 0) ?? 0;
  return [0, ...(order <= 0 ? a : b).slice(1)].join();
}

const named = (c: SetClass | undefined) => c && familiarName(c);

describe('normal and prime form', () => {
  it('normal form is the set itself, rising, with the smallest span there is', () => {
    for (const pcs of ALL) {
      const n = findNormalForm(pcs);
      expect(toPcSet(n.pcs)).toEqual(pcs);
      const spans = orderings(pcs).map((o) => o.sizes.at(-1) ?? 0);
      expect(n.sizes.at(-1) ?? 0).toBe(Math.min(...spans));
      expect([...n.sizes].sort((a, b) => a - b)).toEqual(n.sizes);
      const tied = spans.filter((s) => s === Math.min(...spans)).length > 1;
      expect(n.settledBy === 'span').toBe(!tied);
    }
  });

  it('says how ties are settled', () => {
    expect(findNormalForm([11, 7, 2, 3, 2])).toMatchObject({
      pcs: [11, 2, 3, 7],
      settledBy: 'inside',
    });
    expect(findNormalForm([8, 9, 2, 3])).toMatchObject({
      pcs: [2, 3, 8, 9],
      settledBy: 'lowest',
    });
    expect(findNormalForm([0, 4, 8]).pcs).toEqual([0, 4, 8]);
    expect(findNormalForm([1, 11, 0]).settledBy).toBe('span');
    expect(normalForm([])).toEqual([]);
    expect(normalForm([5])).toEqual([5]);
  });

  it('every transposition and inversion of a set has its prime form', () => {
    for (const { prime } of SET_CLASSES)
      for (const invert of [false, true])
        for (let n = 0; n < 12; n++) {
          const set = operateOnSet(prime, { invert, n });
          expect(primeForm(set)).toEqual(prime);
          expect(setClassOf(set)?.prime).toEqual(prime);
        }
  });

  it('shows the steps to the prime form', () => {
    expect(findPrimeForm([11, 2, 3, 7])).toEqual({
      normal: [11, 2, 3, 7],
      zeroed: [0, 3, 4, 8],
      inverted: [9, 10, 1, 5],
      invertedZeroed: [0, 1, 4, 8],
      prime: [0, 1, 4, 8],
      from: 'inversion',
    });
  });
});

describe('the table of set classes', () => {
  it('has every set class of 3 to 9 notes, once each', () => {
    const computed = new Set(
      ALL.filter((s) => s.length >= 3 && s.length <= 9).map((s) => primeForm(s).join()),
    );
    expect(computed.size).toBe(208);
    expect(new Set(SET_CLASSES.map((c) => c.prime.join()))).toEqual(computed);
    expect(new Set(SET_CLASSES.map((c) => c.forte)).size).toBe(208);
    for (const c of SET_CLASSES) expect(setClassByForte(c.forte)).toBe(c);
    expect(setClassOf([0, 1])).toBeUndefined();
  });

  it('marks Z exactly where two classes share an interval vector', () => {
    for (const c of SET_CLASSES) {
      const same = SET_CLASSES.filter(
        (o) => o.prime.length === c.prime.length && o.vector.join() === c.vector.join(),
      );
      expect(same.length, c.forte).toBe(c.z ? 2 : 1);
      expect(zPartner(c)).toBe(same.find((o) => o !== c));
    }
  });

  it('gives complements the same number, except among six-note sets', () => {
    for (const c of SET_CLASSES) {
      const other = setClassOf(complement(c.prime));
      if (!other) throw new Error(c.forte);
      if (c.prime.length === 6) expect(other.vector).toEqual(c.vector);
      else expect(other.forte.split('–')[1]).toBe(c.forte.split('–')[1]);
    }
  });

  it('differs from Forte’s own method for exactly the six classes the book notes', () => {
    const different = SET_CLASSES.filter((c) => forteForm(c.prime) !== c.prime.join());
    expect(different.map((c) => c.forte)).toEqual([
      '5–20',
      '6–Z29',
      '6–31',
      '7–Z18',
      '7–20',
      '8–26',
    ]);
    for (const c of SET_CLASSES)
      expect(forteOwnForm(c)?.join()).toBe(different.includes(c) ? forteForm(c.prime) : undefined);
  });

  it('names familiar chords and scales', () => {
    const c = parsePitchName('C');
    const chord = (q: ChordQuality) => setClassOf(makeChord(c, q).tones.map(pitchClass));
    const name = (q: ChordQuality) => named(chord(q));
    expect(name('maj')).toBe('major and minor triads');
    expect(chord('min')).toBe(chord('maj'));
    expect(name('dim')).toBe('diminished triad');
    expect(name('aug')).toBe('augmented triad');
    expect(name('maj7')).toBe('major 7th chord');
    expect(name('min7')).toBe('minor 7th chord');
    expect(name('dom7')).toBe('dominant and half-diminished 7th chords');
    expect(chord('hdim7')).toBe(chord('dom7'));
    expect(name('dim7')).toBe('fully diminished 7th chord');
    const byScale: [ScaleType, string][] = [
      ['major', 'major scale and its modes'],
      ['harmonicMinor', 'harmonic minor scale'],
    ];
    for (const [type, text] of byScale)
      expect(named(setClassOf(scale(c, type).map(pitchClass)))).toBe(text);
    const sets: [string, number[]][] = [
      ['pentatonic', [0, 2, 4, 7, 9]],
      ['whole tone', [0, 2, 4, 6, 8, 10]],
      ['melodic minor', [0, 2, 3, 5, 7, 9, 11]],
      ['octatonic', [0, 2, 3, 5, 6, 8, 9, 11]],
    ];
    for (const [text, pcs] of sets) expect(named(setClassOf(pcs))).toContain(text);
    expect(FAMILIAR_CLASSES.every((f) => setClassByForte(f))).toBe(true);
  });

  it('counts every pair once in the interval vector', () => {
    for (const pcs of ALL) {
      const total = intervalVector(pcs).reduce((a, b) => a + b, 0);
      expect(total).toBe((pcs.length * (pcs.length - 1)) / 2);
    }
    expect(formatVector(intervalVector([7, 10, 1, 5]))).toBe('012111');
    expect(formatVector(intervalVector(ALL.at(-1) ?? []))).toBe('12, 12, 12, 12, 12, 6');
  });
});

describe('transposition and inversion', () => {
  it('finds every operation between two sets, and only those', () => {
    expect(operationsBetween([2, 4, 7], [3, 6, 8])).toEqual([{ invert: true, n: 10 }]);
    expect(operationsBetween([0, 4, 8], [0, 4, 8])).toHaveLength(6);
    expect(operationsBetween([0, 1, 2], [0, 1, 3])).toEqual([]);
    for (const { prime } of SET_CLASSES.slice(0, 80))
      for (let n = 0; n < 12; n++) {
        const op = { invert: n % 2 === 0, n };
        expect(operationsBetween(prime, operateOnSet(prime, op))).toContainEqual(op);
      }
  });

  it('turns over around C, then moves up', () => {
    expect(operate(4, { invert: true, n: 3 })).toBe(11);
    expect(formatOperation({ invert: true, n: 11 })).toBe('T₁₁I');
    expect(formatOperation({ invert: false, n: 4 })).toBe('T₄');
  });
});

describe('writing sets', () => {
  it('reads numbers and note names', () => {
    expect(parseSet('11 2, 3 7 2')).toEqual([2, 3, 7, 11]);
    expect(parseSet('E♭ B D')).toEqual([2, 3, 11]);
    expect(parseSet('[8, 9, 0]')).toEqual([0, 8, 9]);
    expect(parseSet('Bb E#')).toEqual([5, 10]);
    expect(parseSet('')).toEqual([]);
    expect(parseSet('12')).toBeNull();
    expect(parseSet('H')).toBeNull();
    expect(formatSet([10, 0, 1])).toBe('[10, 0, 1]');
    expect(formatPrime([0, 1, 3, 4, 6, 7, 9, 10])).toBe('(0134679T)');
    expect(pcLabel(1)).toBe('C♯/D♭');
    expect(pcLabel(5)).toBe('F');
  });

  it('reads a prime form run together, with T and E as 10 and 11', () => {
    for (const { prime } of SET_CLASSES) {
      const form = formatPrime(prime);
      expect(parseSet(form)).toEqual(prime);
      expect(parseSet(form.slice(1, -1).toLowerCase())).toEqual(prime);
    }
    expect(parseSet('(014E)')).toEqual([0, 1, 4, 11]);
    expect(readSet('0148')?.note).toBe('Read as a prime form: 0, 1, 4, 8.');
    // 10 and 11 stay numbers, and only a form that starts on 0 is run together.
    expect(readSet('11')).toEqual({ pcs: [11] });
    expect(parseSet('148')).toBeNull();
    expect(parseSet('01 48')).toBeNull();
  });

  it('reads E by what’s around it, and says so when it’s unclear', () => {
    expect(readSet('0 1 4 E')).toMatchObject({
      pcs: [0, 1, 4, 11],
      note: expect.stringContaining('E is read as 11') as string,
    });
    expect(readSet('C E G')).toEqual({ pcs: [0, 4, 7] });
    expect(readSet('E B')).toEqual({ pcs: [4, 11] });
    expect(readSet('E')).toMatchObject({ pcs: [4], note: expect.any(String) as string });
    expect(readSet('0 E♭ E')).toMatchObject({
      pcs: [0, 3, 4],
      note: expect.stringContaining('the note E') as string,
    });
    expect(readSet('0 2 T')).toEqual({ pcs: [0, 2, 10] });
    expect(parseSet('t e')).toEqual([10, 11]);
  });

  it('a six-note Z set’s partner is the set class of its complement', () => {
    const z = SET_CLASSES.filter((c) => c.z && c.prime.length === 6);
    expect(z).toHaveLength(30);
    for (const c of z) expect(setClassOf(complement(c.prime))).toBe(zPartner(c));
  });

  it('spells a normal form so no natural follows an accidental on its letter', () => {
    for (const { prime } of SET_CLASSES)
      for (let n = 0; n < 12; n++) {
        const pcs = operateOnSet(prime, { invert: false, n });
        const names = spellPcs(pcs);
        expect(names.map(pitchClass)).toEqual(pcs);
        const rising = risingPitches(pcs);
        expect(samePcs(rising.map(pitchClass), pcs)).toBe(true);
        if (pcs.length > 6) continue;
        names.forEach((name, i) => {
          if (name.accidental !== 0) return;
          const before = names.slice(0, i).filter((x) => x.letter === name.letter);
          expect(before, names.map(formatPitchName).join(' ')).toEqual([]);
        });
      }
    expect(risingPitches([11, 2, 3]).map(formatPitch)).toEqual(['B4', 'D5', 'E♭5']);
    expect(risingPitches([0, 1, 2]).map(formatPitch)).toEqual(['C4', 'C♯4', 'D4']);
  });
});
