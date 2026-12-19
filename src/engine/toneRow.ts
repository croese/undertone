/**
 * Tone rows (book ch. 34, M9d): an order of pitch classes, usually all twelve, and its 48 forms. Notes are numbers, as in
 * `setTheory.ts`.
 *
 * Forms are numbered as the book does (§34.1.2), with 0 always C: P and I by their first note, R and RI by their last. So
 * R₃ is P₃ backwards and RI₃ is I₃ backwards. (Others call whichever row comes first P₀.) Everything but `isRow`,
 * `findRowProperties` and `rowMatrix`'s size works for a series of any length (§34.6).
 */
import { mod } from './pitch';
import { E_IS_NOTE, readPcs, type SetClass, setClassOf, subscript } from './setTheory';

export const ROW_KINDS = ['P', 'I', 'R', 'RI'] as const;
export type RowKind = (typeof ROW_KINDS)[number];

export const ROW_KIND_NAMES: Record<RowKind, string> = {
  P: 'Prime',
  I: 'Inversion',
  R: 'Retrograde',
  RI: 'Retrograde inversion',
};

export interface RowForm {
  kind: RowKind;
  n: number;
}

const mod12 = (n: number) => mod(n, 12);
const ALL = Array.from({ length: 12 }, (_, i) => i);

/** R and RI run backwards, so they're numbered by their last note. */
export const isBackwards = (kind: RowKind) => kind === 'R' || kind === 'RI';
export const isInverted = (kind: RowKind) => kind === 'I' || kind === 'RI';

/** All twelve pitch classes, once each. */
export function isRow(pcs: readonly number[]): boolean {
  return pcs.length === 12 && ALL.every((n) => pcs.includes(n));
}

/** "RI₁₀". */
export function formatForm({ kind, n }: RowForm): string {
  return `${kind}${subscript(n)}`;
}

/** Plain letters and digits, for ids and speech: "RI10". */
export const formId = ({ kind, n }: RowForm) => `${kind}${String(n)}`;

export type ReadRow = { row: number[]; note?: string } | { problem: string };

/** A typed row: numbers, note names, or twelve digits run together with T and E. */
export function readRow(text: string): ReadRow {
  const read = readPcs(text);
  if (!read)
    return { problem: 'Type the twelve notes in order, as numbers from 0 to 11 or note names.' };
  const { pcs, unclearE } = read;
  const note =
    unclearE === 11
      ? 'E is read as 11, beside T for 10. For the note E, type 4.'
      : unclearE === 4
        ? E_IS_NOTE
        : undefined;
  const twice = pcs.find((p, i) => pcs.indexOf(p) < i);
  if (twice !== undefined)
    return { problem: `${String(twice)} comes twice. A row has every note once.` };
  const missing = ALL.filter((n) => !pcs.includes(n));
  if (missing.length > 0)
    return {
      problem: `${String(pcs.length)} of 12 notes. Still to come: ${missing.join(', ')}.`,
    };
  return { row: pcs, ...(note ? { note } : {}) };
}

/** One form of a row, in order. */
export function rowForm(row: readonly number[], { kind, n }: RowForm): number[] {
  const [first = 0] = row;
  const out = row.map((p) => mod12(isInverted(kind) ? first - p + n : p - first + n));
  return isBackwards(kind) ? out.reverse() : out;
}

/** The row's own name: the prime form that starts on its first note. */
export const ownForm = (row: readonly number[]): RowForm => ({ kind: 'P', n: row[0] ?? 0 });

/** Every name these notes have as a form of the row: none, one, or two for a row that mirrors itself. */
export function formsMatching(row: readonly number[], notes: readonly number[]): RowForm[] {
  return ROW_KINDS.flatMap((kind) => ALL.map((n) => ({ kind, n }))).filter(
    (form) => rowForm(row, form).join() === notes.join(),
  );
}

/** Half steps up from each note to the next, 1–11 (octaves don't count). */
export function rowSteps(row: readonly number[]): number[] {
  return row.slice(1).map((p, i) => mod12(p - (row[i] ?? 0)));
}

/**
 * The matrix (§34.4): the row across the top, its inversion down the left side, and each line the row starting on that
 * note. Read left to right for P, right to left for R, down for I, up for RI.
 */
export function rowMatrix(row: readonly number[]): number[][] {
  const down = rowForm(row, { kind: 'I', n: row[0] ?? 0 });
  return down.map((n) => rowForm(row, { kind: 'P', n }));
}

/** The row cut into groups of `size`. */
export function rowSegments(row: readonly number[], size: number): number[][] {
  return Array.from({ length: Math.ceil(row.length / size) }, (_, i) =>
    row.slice(i * size, (i + 1) * size),
  );
}

export interface RowProperties {
  /** Sizes (3, 4 or 6) whose groups are all one set class: a derived row, for 3 and 4. */
  alike: { size: number; setClass: SetClass }[];
  /** Different forms: 48, or 24 for a row that is a transposition of its own retrograde or retrograde inversion. */
  forms: number;
  /** Another name for the row itself, when it has one: the mirror that leaves only 24. */
  mirror?: RowForm;
  /**
   * Forms whose first six notes are the six that the row's first half leaves out, so the two halves together make all
   * twelve (hexachordal combinatoriality), each with every name it has: two for a row that mirrors itself. The row's own
   * retrograde always does, whatever it's called, and isn't listed.
   */
  partners: RowForm[][];
}

export function findRowProperties(row: readonly number[]): RowProperties {
  const alike = [3, 4, 6].flatMap((size) => {
    const [first, ...rest] = rowSegments(row, size).map(setClassOf);
    return first && rest.every((c) => c === first) ? [{ size, setClass: first }] : [];
  });
  const names = formsMatching(row, row);
  const mirror = names.find((f) => f.kind !== 'P');
  const half = row.slice(0, 6);
  const backwards = [...row].reverse().join();
  // By their notes, not their names: in a row that mirrors itself each form has two.
  const partners = new Map<string, RowForm[]>();
  for (const form of ROW_KINDS.flatMap((kind) => ALL.map((n) => ({ kind, n })))) {
    const notes = rowForm(row, form);
    const key = notes.join();
    if (key === backwards || notes.slice(0, 6).some((p) => half.includes(p))) continue;
    partners.set(key, [...(partners.get(key) ?? []), form]);
  }
  return {
    alike,
    forms: 48 / names.length,
    partners: [...partners.values()],
    ...(mirror ? { mirror } : {}),
  };
}
