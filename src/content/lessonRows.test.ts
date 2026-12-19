/// <reference types="node" />
/** The numbers in the ch. 34–35 lessons (M9d): every row, form, table and claim is what the engine finds. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePitch, pitchClass } from '../engine/pitch';
import { rotate, rotationsDiffer } from '../engine/process';
import { formatPrime, formatSet, normalForm, primeForm } from '../engine/setTheory';
import {
  findRowProperties,
  formatForm,
  readRow,
  rowForm,
  type RowKind,
  rowMatrix,
  rowSteps,
} from '../engine/toneRow';
import { parsePattern } from '../exercises/processes';

const lesson = (chapter: number, id: string) =>
  readFileSync(
    join(process.cwd(), `src/content/lessons/ch${String(chapter)}`, `${id}.mdx`),
    'utf8',
  );
const ROW = [0, 3, 1, 8, 7, 10, 2, 11, 9, 4, 6, 5];
const form = (kind: RowKind, n: number, row = ROW) => rowForm(row, { kind, n });
const examples = (text: string) =>
  [...text.matchAll(/<Example notes="([^"]+)" (?:labels="([^"]+)" )?caption="([^"]+)"/g)].map(
    (m) => ({
      columns: (m[1] ?? '')
        .split(' ')
        .map((c) => c.split('+').map((n) => pitchClass(parsePitch(n)))),
      labels: (m[2] ?? '').split('|'),
      caption: m[3] ?? '',
    }),
  );
const row = (text: string) => {
  const r = readRow(text);
  if (!('row' in r)) throw new Error(r.problem);
  return r.row;
};
const OP25 = row('E F G Db Gb Eb Ab D B C A Bb');
const OP24 = row('11 10 2 3 7 6 8 4 5 0 1 9');

describe('serialism lessons', () => {
  it('every example’s labels are its notes', () => {
    for (const id of ['twelve-tone-technique', 'rows-in-music', 'serialism-beyond-twelve-tones'])
      for (const { columns, labels } of examples(lesson(34, id)).filter((e) => e.labels[0]))
        columns.forEach((c, i) => {
          expect([...c].sort((a, b) => a - b)).toEqual(
            (labels[i] ?? '')
              .split(' ')
              .map(Number)
              .sort((a, b) => a - b),
          );
        });
    expect(examples(lesson(34, 'twelve-tone-technique'))[0]?.columns.flat()).toEqual(ROW);
  });

  it('determining: the steps, and the worked RI₄', () => {
    expect(rowSteps(ROW).slice(0, 3)).toEqual([3, 10, 7]);
    expect(rowSteps(form('I', 0)).slice(0, 3)).toEqual([9, 2, 5]);
    const ri4 = form('RI', 4);
    expect(ri4.slice(0, 3)).toEqual([11, 10, 0]);
    expect(rowSteps(ri4).slice(0, 2)).toEqual([11, 2]);
    expect([...ri4].reverse().slice(0, 3)).toEqual([4, 1, 3]);
    expect(rowSteps([...ri4].reverse()).slice(0, 2)).toEqual([9, 2]);
  });

  it('writing: the table of forms, and op. 25', () => {
    const text = lesson(34, 'writing-row-forms');
    const lines = [...text.matchAll(/^\| (RI|[PIR])([₀-₉]+) \| ([\d, ]+) \|$/gm)];
    expect(lines).toHaveLength(5);
    for (const [, kind, sub = '', cells = ''] of lines)
      expect(cells.split(', ').map(Number)).toEqual(
        form(kind as RowKind, '₀₁₂₃₄₅₆₇₈₉'.indexOf(sub)),
      );
    expect(OP25.slice(0, 4)).toEqual([4, 5, 7, 1]);
    expect(form('P', 10, OP25).slice(0, 4)).toEqual([10, 11, 1, 7]);
    expect(form('I', 10, OP25).slice(0, 4)).toEqual([10, 9, 7, 1]);
    expect(text).toContain(OP25.join(' '));
  });

  it('matrix: the corner shown', () => {
    const lines = [
      ...lesson(34, 'twelve-tone-matrix').matchAll(/^\| \*\*(\d+)\*\* \| ([\d |*]+) \|$/gm),
    ].map((m) => [Number(m[1]), ...(m[2] ?? '').replace(/\*/g, '').split(' | ').map(Number)]);
    expect(lines).toEqual(
      rowMatrix(ROW)
        .slice(0, 4)
        .map((l) => l.slice(0, 4)),
    );
  });

  it('rows in music: the chords, the overlap, and the famous rows', () => {
    const [chords, overlap] = examples(lesson(34, 'rows-in-music'));
    expect(chords?.caption.match(/\d+/g)?.map(Number)).toEqual(ROW);
    expect(overlap?.columns.flat()).toEqual([...ROW.slice(-3), ...form('P', 5).slice(1, 4)]);
    // Op. 25: G (7) and D♭ (1) side by side in P₄, P₁₀, I₄, I₁₀ and so in their retrogrades.
    for (const kind of ['P', 'I', 'R', 'RI'] as const)
      for (const n of [4, 10]) expect(form(kind, n, OP25).join(' ')).toMatch(/(^| )(7 1|1 7)( |$)/);
    expect(
      findRowProperties(OP24).alike.map((a) => [a.size, formatPrime(a.setClass.prime)]),
    ).toContainEqual([3, '(014)']);
    const op21 = row('9, 6, 7, 8, 4, 5, 11, 10, 2, 1, 0, 3');
    const { forms, mirror } = findRowProperties(op21);
    expect([forms, mirror && formatForm(mirror)]).toEqual([24, 'R₃']);
    expect((op21[0] ?? 0) - 3).toBe(6);
  });

  it('the five-note series: its four forms and its set class', () => {
    const series = examples(lesson(34, 'serialism-beyond-twelve-tones'));
    const p2 = series[0]?.columns.flat() ?? [];
    for (const { columns, caption } of series) {
      const kind = /^(RI|[PIR])₂/.exec(caption)?.[1] as RowKind;
      expect(columns.flat(), caption).toEqual(form(kind, 2, p2));
    }
    expect(series).toHaveLength(4);
    expect(formatSet(normalForm(p2))).toBe('[2, 4, 5, 7, 8]');
    expect(formatPrime(primeForm(p2))).toBe('(01346)');
  });
});

describe('minimalism lessons', () => {
  it('phase patterns look different from every starting point', () => {
    const patterns = [...lesson(35, 'phase-shifting').matchAll(/<PhasePlayer pattern="([^"]+)"/g)];
    expect(patterns.map((m) => m[1]?.split(' ').length)).toEqual([8, 12]);
    for (const [, text = ''] of patterns)
      expect(
        rotationsDiffer(
          parsePattern(text).map((p) =>
            p === null ? null : p === 'x' ? 1 : p.octave * 12 + pitchClass(p),
          ),
        ),
      ).toBe(true);
  });

  it('the rotation table', () => {
    const lines = [
      ...lesson(35, 'phase-shifting').matchAll(/^\| (\d) \| ([A-E ]+) \| ([A-E ]+) \|$/gm),
    ];
    expect(lines).toHaveLength(5);
    for (const [, k, first = '', second = ''] of lines)
      expect(second.split(' ')).toEqual(rotate(first.split(' '), Number(k)));
  });
});
