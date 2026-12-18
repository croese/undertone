/**
 * Binary, ternary, sonata and rondo forms (book ch. 24–25, M8d), from what each phrase does: how it begins, how it
 * ends, its cadence and the key it cadences in. Pieces come in sections; a section is a reprise when it's
 * repeated.
 *
 * Small forms (ch. 24) are named the book's way, e.g. "two-reprise continuous rounded binary":
 * - **sectional** when the first section ends with an authentic cadence in the tonic, **continuous** otherwise
 *   (in a new key, or on a half cadence) (§24.2);
 * - **two-reprise** when both halves are repeated (§24.2);
 * - **rounded** binary when the second half brings back the opening, after a contrasting start (§24.4);
 *   **balanced** when the first half cadences in a new key and the second ends with the same cadence in the tonic
 *   (§24.3); otherwise **simple** (§24.5);
 * - **ternary** when a complete first section returns after a middle section that could stand alone: as long as
 *   the first and closed with its own authentic cadence (§24.7–24.8, "proportion");
 * - the **binary principle**: the first half modulates, the second returns to the tonic (§24.6).
 *
 * Large forms (ch. 25) go by their sections in order, a letter for each theme (A the refrain or primary theme)
 * and "Dev" for a development: A B A C A or A B A B A is a five-part rondo, A B A C A B A a seven-part rondo,
 * A B A Dev A B A a sonata rondo, A B Dev A B a sonata (B first in a new key, then in the tonic) and A B A B the
 * same without its development, a sonatina (§25.1–25.3).
 */
import type { Cadence } from './phrase';
import { aCadence } from './phrase';

/** A key relative to the piece's tonic, as a Roman numeral. */
export const KEY_DEGREES = ['I', 'ii', 'iii', 'IV', 'V', 'vi'] as const;
export type KeyDegree = (typeof KEY_DEGREES)[number];

/** How a key is said relative to the tonic. */
export const KEY_DEGREE_NAMES: Record<KeyDegree, string> = {
  I: 'the tonic',
  ii: 'the supertonic',
  iii: 'the mediant',
  IV: 'the subdominant',
  V: 'the dominant',
  vi: 'the relative minor',
};

/** A phrase as the forms see it. */
export interface FormPhraseInfo {
  /** Phrases with the same opening begin alike. */
  opening: string;
  /** Phrases with the same ending end alike (in whatever key). */
  ending: string;
  cadence: Cadence;
  /** The key it cadences in. */
  key: KeyDegree;
}

export interface FormSectionInfo {
  phrases: FormPhraseInfo[];
  /** Played twice (a reprise: ‖: … :‖). */
  repeated?: boolean;
}

export const SMALL_FORMS = ['simpleBinary', 'balancedBinary', 'roundedBinary', 'ternary'] as const;
export type SmallForm = (typeof SMALL_FORMS)[number];

export const SMALL_FORM_NAMES: Record<SmallForm, string> = {
  simpleBinary: 'Simple binary',
  balancedBinary: 'Balanced binary',
  roundedBinary: 'Rounded binary',
  ternary: 'Ternary',
};

export type Continuity = 'sectional' | 'continuous';

const authentic = (c: Cadence) => c === 'pac' || c === 'iac';
const lastPhrase = (s: FormSectionInfo | undefined) => s?.phrases.at(-1);
const closesIn = (s: FormSectionInfo | undefined, key?: KeyDegree) => {
  const p = lastPhrase(s);
  return !!p && authentic(p.cadence) && (key === undefined || p.key === key);
};
const samePhrase = (a: FormPhraseInfo, b: FormPhraseInfo) =>
  a.opening === b.opening && a.ending === b.ending && a.cadence === b.cadence && a.key === b.key;

/**
 * Ternary (§24.7–24.8): three sections, the third the first again, phrase for phrase, and the middle one able to
 * stand alone: at least as long as the first, and closed with an authentic cadence of its own.
 */
export function isTernary(sections: readonly FormSectionInfo[]): boolean {
  const [a, b, a2] = sections;
  if (sections.length !== 3 || !a || !b || !a2) return false;
  const restated =
    a2.phrases.length === a.phrases.length &&
    a2.phrases.every((p, i) => {
      const q = a.phrases[i];
      return !!q && samePhrase(p, q);
    });
  return restated && b.phrases.length >= a.phrases.length && closesIn(b);
}

/** The two halves of a binary form: the first section, and everything after it. */
function halves(sections: readonly FormSectionInfo[]): [FormPhraseInfo[], FormPhraseInfo[]] {
  const [first, ...rest] = sections;
  return [first?.phrases ?? [], rest.flatMap((s) => s.phrases)];
}

/** The second half brings back the opening, after beginning with something else (§24.4). */
export function isRounded(sections: readonly FormSectionInfo[]): boolean {
  const [a, b] = halves(sections);
  const opening = a[0]?.opening;
  const [first, ...later] = b;
  return (
    !!opening &&
    !!first &&
    first.opening !== opening &&
    later.some((p) => p.opening === opening) &&
    b.at(-1)?.key === 'I'
  );
}

/** The first half cadences in a new key; the second ends with the same ending in the tonic (§24.3). */
export function isBalanced(sections: readonly FormSectionInfo[]): boolean {
  const [a, b] = halves(sections);
  const end1 = a.at(-1);
  const end2 = b.at(-1);
  return (
    !!end1 &&
    !!end2 &&
    authentic(end1.cadence) &&
    end1.key !== 'I' &&
    end2.key === 'I' &&
    end2.ending === end1.ending
  );
}

/**
 * The small form a piece of two or three sections makes. Ternary first (it can't also be binary); a return of the
 * opening makes a binary rounded even if its endings also match.
 */
export function classifySmallForm(sections: readonly FormSectionInfo[]): SmallForm | null {
  if (sections.length < 2 || sections.length > 3) return null;
  if (isTernary(sections)) return 'ternary';
  if (isRounded(sections)) return 'roundedBinary';
  if (isBalanced(sections)) return 'balancedBinary';
  return 'simpleBinary';
}

/** Sectional when the first section ends with an authentic cadence in the tonic (§24.2). */
export const continuity = (sections: readonly FormSectionInfo[]): Continuity =>
  closesIn(sections[0], 'I') ? 'sectional' : 'continuous';

/** The first section modulates (an authentic cadence in a new key) and the piece ends in the tonic (§24.6). */
export function followsBinaryPrinciple(sections: readonly FormSectionInfo[]): boolean {
  const first = lastPhrase(sections[0]);
  return !!first && authentic(first.cadence) && first.key !== 'I' && closesIn(sections.at(-1), 'I');
}

/** Both halves repeated (§24.2). In a ternary form, every section. */
export function isTwoReprise(sections: readonly FormSectionInfo[]): boolean {
  return sections.length >= 2 && sections.every((s) => s.repeated);
}

/** The book's full name: "two-reprise continuous rounded binary". */
export function smallFormName(sections: readonly FormSectionInfo[]): string | null {
  const form = classifySmallForm(sections);
  if (!form) return null;
  const words = [
    isTwoReprise(sections) ? 'two-reprise' : '',
    continuity(sections),
    SMALL_FORM_NAMES[form].toLowerCase(),
  ];
  return words.filter(Boolean).join(' ');
}

const where = (p: FormPhraseInfo) =>
  p.key === 'I' ? 'in the tonic' : `in ${KEY_DEGREE_NAMES[p.key]} (${p.key})`;

/** Why the first section makes the piece sectional or continuous. */
export function explainContinuity(sections: readonly FormSectionInfo[]): string {
  const p = lastPhrase(sections[0]);
  if (!p) return '';
  const ends = `The first section ends with ${aCadence(p.cadence)} ${where(p)}`;
  return continuity(sections) === 'sectional'
    ? `${ends}: it could end the piece, so the form is sectional.`
    : `${ends}: it can't end the piece, so the form is continuous.`;
}

/** Why the piece is the small form it is. */
export function explainSmallForm(sections: readonly FormSectionInfo[]): string {
  const form = classifySmallForm(sections);
  const [a, b] = halves(sections);
  const end1 = a.at(-1);
  switch (form) {
    case 'ternary': {
      const middle = sections[1];
      return `Three sections: the first comes back whole after a middle section of ${String(middle?.phrases.length ?? 0)} phrases that ends with ${aCadence(lastPhrase(middle)?.cadence ?? 'pac')} of its own. The middle could stand alone, so it's ternary (A B A), not rounded binary.`;
    }
    case 'roundedBinary':
      return `The second half begins with new material, then brings back the piece's opening and ends in the tonic: rounded binary.`;
    case 'balancedBinary':
      return `The first half ends with ${end1 ? aCadence(end1.cadence) : 'a cadence'} ${end1 ? where(end1) : ''}; the second ends with the same cadence, now in the tonic. The endings match without the opening coming back: balanced binary.`;
    case 'simpleBinary':
      return `Two halves; the second ${b.some((p) => p.opening === a[0]?.opening) ? 'begins like the first but ' : ''}doesn't bring the opening back later, and the endings don't match: simple binary.`;
    case null:
      return '';
  }
}

/** Why the piece does or doesn't follow the binary principle. */
export function explainBinaryPrinciple(sections: readonly FormSectionInfo[]): string {
  const first = lastPhrase(sections[0]);
  if (!first) return '';
  if (followsBinaryPrinciple(sections))
    return `The first section modulates (${aCadence(first.cadence)} ${where(first)}) and the piece returns to the tonic: the binary principle.`;
  return !authentic(first.cadence) || first.key === 'I'
    ? `The first section doesn't modulate (it ends with ${aCadence(first.cadence)} ${where(first)}), so it doesn't follow the binary principle.`
    : `The piece doesn't end in the tonic, so it doesn't follow the binary principle.`;
}

// ── Large forms (ch. 25) ─────────────────────────────────────────────────────────────────────────────────────

export const LARGE_FORMS = [
  'sonata',
  'sonatina',
  'fivePartRondo',
  'sevenPartRondo',
  'sonataRondo',
] as const;
export type LargeForm = (typeof LARGE_FORMS)[number];

export const LARGE_FORM_NAMES: Record<LargeForm, string> = {
  sonata: 'Sonata form',
  sonatina: 'Sonatina form',
  fivePartRondo: 'Five-part rondo',
  sevenPartRondo: 'Seven-part rondo',
  sonataRondo: 'Sonata rondo',
};

/** A large section: a theme (A, B, C) in a key, or a development. Transitions and closings belong to a theme. */
export interface LargeSectionInfo {
  /** "A", "B", "C" or "Dev". */
  theme: string;
  key: KeyDegree;
}

/** The letter scheme: "A B A C A". */
export const letterScheme = (sections: readonly LargeSectionInfo[]) =>
  sections.map((s) => s.theme).join(' ');

const SCHEMES: Record<string, LargeForm> = {
  'A B A C A': 'fivePartRondo',
  'A B A B A': 'fivePartRondo',
  'A B A C A B A': 'sevenPartRondo',
  'A B A Dev A B A': 'sonataRondo',
  'A B Dev A B': 'sonata',
  'A B A B': 'sonatina',
};

/**
 * The large form: by the letter scheme, and for a sonata or sonatina the keys too: B first away from the tonic,
 * then in it (the sonata principle, §25.1.3); the refrain of a rondo always in the tonic (§25.3).
 */
export function classifyLargeForm(sections: readonly LargeSectionInfo[]): LargeForm | null {
  const form = SCHEMES[letterScheme(sections)];
  if (!form) return null;
  const a = sections.filter((s) => s.theme === 'A');
  if (a.some((s) => s.key !== 'I')) return null;
  if (form === 'sonata' || form === 'sonatina') {
    const [b1, b2] = sections.filter((s) => s.theme === 'B');
    if (!b1 || !b2 || b1.key === 'I' || b2.key !== 'I') return null;
  }
  return form;
}

/** Why the sections make the form they do. */
export function explainLargeForm(sections: readonly LargeSectionInfo[]): string {
  const form = classifyLargeForm(sections);
  const scheme = letterScheme(sections);
  const b = sections.filter((s) => s.theme === 'B');
  const bKeys = b.map((s) => s.key).join(', then ');
  switch (form) {
    case 'fivePartRondo':
      return `${scheme}: the refrain (A) three times in the tonic, with an episode between each: a five-part rondo.`;
    case 'sevenPartRondo':
      return `${scheme}: the refrain four times, the episodes B, C, then B again: a seven-part rondo.`;
    case 'sonataRondo':
      return `${scheme}: a seven-part rondo whose middle episode is a development: a sonata rondo.`;
    case 'sonata':
      return `${scheme}: an exposition (A, then B in ${bKeys.split(', then ')[0] ?? ''}), a development, and a recapitulation with B in the tonic (${bKeys}): sonata form.`;
    case 'sonatina':
      return `${scheme}: an exposition and a recapitulation (B in ${bKeys}) with no development between: sonatina form.`;
    case null:
      return `${scheme}: none of the book's large forms.`;
  }
}
