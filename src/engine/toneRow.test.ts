import { describe, expect, it } from 'vitest';
import {
  findRowProperties,
  formatForm,
  formsMatching,
  isRow,
  readRow,
  ROW_KINDS,
  rowForm,
  rowMatrix,
  rowSegments,
  rowSteps,
} from './toneRow';

/** Schoenberg op. 25, Webern opp. 24 and 21, Berg's Violin Concerto. */
const OP25 = [4, 5, 7, 1, 6, 3, 8, 2, 11, 0, 9, 10];
const OP24 = [11, 10, 2, 3, 7, 6, 8, 4, 5, 0, 1, 9];
const OP21 = [9, 6, 7, 8, 4, 5, 11, 10, 2, 1, 0, 3];
const BERG = [7, 10, 2, 6, 9, 0, 4, 8, 11, 1, 3, 5];

const mod12 = (n: number) => ((n % 12) + 12) % 12;

describe('row forms', () => {
  it('number P and I by their first note, R and RI by their last', () => {
    for (const row of [OP25, OP24, OP21, BERG])
      for (let n = 0; n < 12; n++) {
        expect(rowForm(row, { kind: 'P', n })[0]).toBe(n);
        expect(rowForm(row, { kind: 'I', n })[0]).toBe(n);
        expect(rowForm(row, { kind: 'R', n }).at(-1)).toBe(n);
        expect(rowForm(row, { kind: 'RI', n }).at(-1)).toBe(n);
        for (const kind of ROW_KINDS) expect(isRow(rowForm(row, { kind, n }))).toBe(true);
      }
    expect(rowForm(OP25, { kind: 'P', n: 4 })).toEqual(OP25);
  });

  it('keep, turn over or reverse the steps', () => {
    const steps = rowSteps(OP25);
    const of = (kind: (typeof ROW_KINDS)[number]) => rowSteps(rowForm(OP25, { kind, n: 3 }));
    expect(of('P')).toEqual(steps);
    expect(of('I')).toEqual(steps.map((s) => mod12(-s)));
    expect(of('R')).toEqual([...steps].reverse().map((s) => mod12(-s)));
    expect(of('RI')).toEqual([...steps].reverse());
  });

  it('are found again from their notes', () => {
    for (const kind of ROW_KINDS)
      for (let n = 0; n < 12; n++)
        expect(formsMatching(OP25, rowForm(OP25, { kind, n }))).toEqual([{ kind, n }]);
    expect(formsMatching(OP25, OP24)).toEqual([]);
    // Webern's op. 21 is its own retrograde a tritone away.
    expect(formsMatching(OP21, OP21).map(formatForm)).toEqual(['P₉', 'R₃']);
  });

  it('work for a shorter series', () => {
    expect(rowForm([4, 3, 0, 1, 2], { kind: 'I', n: 4 })).toEqual([4, 5, 8, 7, 6]);
    expect(rowForm([4, 3, 0, 1, 2], { kind: 'RI', n: 0 })).toEqual([2, 3, 4, 1, 0]);
  });
});

it('the matrix reads P across, I down, R and RI back', () => {
  const m = rowMatrix(OP25);
  expect(m[0]).toEqual(OP25);
  m.forEach((line, i) => {
    expect(line).toEqual(rowForm(OP25, { kind: 'P', n: line[0] ?? 0 }));
    const column = m.map((l) => l[i] ?? 0);
    expect(column).toEqual(rowForm(OP25, { kind: 'I', n: column[0] ?? 0 }));
    expect([...line].reverse()).toEqual(rowForm(OP25, { kind: 'R', n: line[0] ?? 0 }));
    expect([...column].reverse()).toEqual(rowForm(OP25, { kind: 'RI', n: column[0] ?? 0 }));
    // The same note all down the diagonal.
    expect(line[i]).toBe(OP25[0]);
  });
});

it('reads typed rows and says what is missing', () => {
  const row = (text: string) => {
    const r = readRow(text);
    return 'row' in r ? r.row : r.problem;
  };
  expect(row('E F G Db Gb Eb Ab D B C A Bb')).toEqual(OP25);
  expect(row('4 5 7 1 6 3 8 2 11 0 9 10')).toEqual(OP25);
  expect(row('4571638 2E09T')).toMatch(/Type the twelve/);
  expect(row('45716382E09T')).toEqual(OP25);
  expect(row('4, 5, 7, 1, 6, 3, 8, 2, E, 0, 9, T')).toEqual(OP25);
  expect(row('4 5 4')).toBe('4 comes twice. A row has every note once.');
  expect(row('0 1 2 3 4 5 6 7 8 9')).toBe('10 of 12 notes. Still to come: 10, 11.');
  expect(row('')).toContain('0 of 12 notes');
  expect(row('0 1 H')).toMatch(/Type the twelve/);
});

it('says how it read an E, in a row’s words', () => {
  expect(readRow('4 5 7 1 6 3 8 2 E 0 9 T')).toEqual({
    row: OP25,
    note: 'E is read as 11, beside T for 10. For the note E, type 4.',
  });
  expect(readRow('E F G Db Gb Eb Ab D B C A 10')).toEqual({
    row: OP25,
    note: 'E is read as the note E, 4. For 11, type 11.',
  });
  expect(readRow('E F G Db Gb Eb Ab D B C A Bb')).toEqual({ row: OP25 });
});

describe('row properties', () => {
  it('finds derived rows', () => {
    expect(rowSegments(OP24, 3)).toHaveLength(4);
    expect(findRowProperties(OP24).alike.map((a) => [a.size, a.setClass.forte])).toContainEqual([
      3,
      '3–3',
    ]);
    expect(findRowProperties(BERG).alike).toEqual([]);
  });

  it('counts the different forms', () => {
    const different = (row: number[]) =>
      new Set(
        ROW_KINDS.flatMap((kind) =>
          Array.from({ length: 12 }, (_, n) => rowForm(row, { kind, n }).join()),
        ),
      ).size;
    for (const row of [OP25, OP24, OP21, BERG])
      expect(findRowProperties(row).forms).toBe(different(row));
    expect(findRowProperties(OP21)).toMatchObject({ forms: 24, mirror: { kind: 'R', n: 3 } });
    expect(findRowProperties(OP25).mirror).toBeUndefined();
  });

  it('finds the forms whose first halves complete each other', () => {
    for (const row of [OP25, OP24, OP21, BERG])
      for (const f of findRowProperties(row).partners.flat())
        expect(new Set([...row.slice(0, 6), ...rowForm(row, f).slice(0, 6)]).size).toBe(12);
    // Schoenberg's Fourth Quartet, op. 37: the textbook case, its inversion five half steps up.
    const op37 = [2, 1, 9, 10, 5, 3, 4, 0, 8, 7, 6, 11];
    expect(findRowProperties(op37).partners.flat().map(formatForm)).toContain('I₇');
  });

  it('lists each such form once, with both names, and never the row’s own retrograde', () => {
    const partners = (row: number[]) =>
      findRowProperties(row).partners.map((names) => names.map(formatForm));
    expect(partners(OP21)).toEqual([['I₁₀', 'RI₄']]);
    const chromatic = Array.from({ length: 12 }, (_, i) => i);
    expect(partners(chromatic)).toEqual([['P₆', 'RI₅']]);
    for (const row of [OP25, OP24, OP21, BERG, chromatic]) {
      const notes = findRowProperties(row).partners.map((names) => {
        const each = new Set(names.map((f) => rowForm(row, f).join()));
        expect(each.size).toBe(1);
        return [...each].join();
      });
      expect(new Set(notes).size).toBe(notes.length);
      expect(notes).not.toContain([...row].reverse().join());
    }
  });
});
