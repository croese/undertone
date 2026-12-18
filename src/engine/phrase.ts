/**
 * Phrases in combination (book ch. 13, M8b): the cadence a phrase ends with, the letters an analysis gives
 * phrases (a, a′, b), and what two to four phrases make together: a period (parallel or contrasting), a
 * repeated phrase, a phrase group or chain, an asymmetrical, double or repeated period.
 *
 * A phrase is described by what the forms depend on: its opening (an id: phrases with the same id begin
 * alike) and its cadence. The rules are the book's (§13.3–13.8): a period ends with a more conclusive cadence
 * than it began with; parallel and contrasting go by how the phrases begin; a phrase group or chain ends with a
 * half cadence; a double period's second pair answers the first pair's weaker cadence.
 */
import type { ChordId } from './chord';
import { degreeOfLetter, type KeyContext } from './key';
import type { MelodyNote } from './melody';
import { type HarmonySpan, prettyNumeral } from './nct';
import { formatPitchName, samePitchName } from './pitch';

export const CADENCES = ['pac', 'iac', 'hc', 'pc', 'dc'] as const;
export type Cadence = (typeof CADENCES)[number];

export const CADENCE_ABBR: Record<Cadence, string> = {
  pac: 'PAC',
  iac: 'IAC',
  hc: 'HC',
  pc: 'PC',
  dc: 'DC',
};

export const CADENCE_NAMES: Record<Cadence, string> = {
  pac: 'perfect authentic cadence',
  iac: 'imperfect authentic cadence',
  hc: 'half cadence',
  pc: 'plagal cadence',
  dc: 'deceptive cadence',
};

/** A cadence's name or abbreviation with its article, as it's said: "an imperfect authentic cadence", "an IAC". */
export function aCadence(c: Cadence, abbr = false): string {
  const word = abbr ? CADENCE_ABBR[c] : CADENCE_NAMES[c];
  // Abbreviations are said letter by letter: "an IAC", "an HC" (aitch).
  const an = abbr ? c === 'iac' || c === 'hc' : /^[aeiou]/.test(word);
  return `${an ? 'an' : 'a'} ${word}`;
}

/**
 * How conclusive a cadence is (book §13.3): the ones that end on the tonic are conclusive, and a PAC most of
 * all; a half or deceptive cadence isn't. A plagal cadence is ranked with the IAC (the book: rarer, and a
 * root-position one can count as more conclusive than an inverted IAC).
 */
export function conclusiveness(c: Cadence): number {
  return c === 'pac' ? 3 : c === 'iac' || c === 'pc' ? 2 : 1;
}

const degree = (k: KeyContext, c: ChordId) => degreeOfLetter(k, c.root.letter);
const isDominant = (k: KeyContext, c: ChordId) =>
  (degree(k, c) === 5 && (c.quality === 'maj' || c.quality === 'dom7')) ||
  (degree(k, c) === 7 && (c.quality === 'dim' || c.quality === 'dim7' || c.quality === 'hdim7'));
const isTonic = (k: KeyContext, c: ChordId) =>
  samePitchName(c.root, k.tonic) && (c.quality === 'maj' || c.quality === 'min');

/**
 * The cadence the chords and melody end with (book §7.6, §13.1), or null if the last two chords make none:
 * V–I (or vii°–I) is authentic, perfect only with both chords in root position, V not vii°, and the tonic in the
 * melody at the end; IV–I plagal; V–vi deceptive; anything ending on V a half cadence.
 */
export function cadenceAt(
  spans: readonly HarmonySpan[],
  melody: readonly MelodyNote[],
  k: KeyContext,
): Cadence | null {
  const last = spans.at(-1);
  if (!last) return null;
  const final = last.chord;
  if (degree(k, final) === 5 && isDominant(k, final)) return 'hc';
  const before = [...spans].reverse().find((s) => s.label !== last.label)?.chord;
  if (!before) return null;
  if (isTonic(k, final)) {
    if (isDominant(k, before)) {
      const top = [...melody].reverse().find((n) => n.pitch)?.pitch;
      const perfect =
        degree(k, before) === 5 &&
        before.inversion === 0 &&
        final.inversion === 0 &&
        !!top &&
        samePitchName(top, k.tonic);
      return perfect ? 'pac' : 'iac';
    }
    if (degree(k, before) === 4 && final.inversion === 0) return 'pc';
    return null;
  }
  if (degree(k, final) === 6 && isDominant(k, before) && degree(k, before) === 5) return 'dc';
  return null;
}

/** Why the phrase ends with the cadence it does (`cadenceAt`), from its last two chords and top note. */
export function explainCadence(
  spans: readonly HarmonySpan[],
  melody: readonly MelodyNote[],
  k: KeyContext,
): string {
  const cadence = cadenceAt(spans, melody, k);
  const last = spans.at(-1);
  const before = last ? [...spans].reverse().find((s) => s.label !== last.label) : undefined;
  const [a, b] = [prettyNumeral(before?.label ?? ''), prettyNumeral(last?.label ?? '')];
  const top = [...melody].reverse().find((n) => n.pitch)?.pitch;
  const topName = top ? formatPitchName(top) : '';
  switch (cadence) {
    case 'pac':
      return `It ends ${a}–${b}, both in root position, with the tonic (${topName}) on top: a perfect authentic cadence.`;
    case 'iac': {
      const reason =
        before && degree(k, before.chord) === 7
          ? `${a} stands in for V`
          : before && before.chord.inversion > 0
            ? `${a} is inverted`
            : last && last.chord.inversion > 0
              ? `${b} is inverted`
              : `the melody ends on ${topName}, not the tonic`;
      return `It ends ${a}–${b}, but ${reason}, so the authentic cadence is imperfect.`;
    }
    case 'hc':
      return `It stops on ${b}, which sounds unfinished: a half cadence.`;
    case 'pc':
      return `It ends ${a}–${b}, the “amen” cadence: a plagal cadence.`;
    case 'dc':
      return `${a} goes to ${b} instead of I, a surprise: a deceptive cadence.`;
    case null:
      return `It ends ${a}–${b}, which isn’t a cadence.`;
  }
}

/** A phrase as the forms see it: phrases with the same `opening` begin alike. */
export interface PhraseInfo {
  opening: string;
  cadence: Cadence;
}

const PRIMES = ['', '′', '″', '‴'];

/**
 * The letters an analysis gives the phrases (book §13.3.5): a new opening gets the next letter; one that begins
 * like an earlier phrase gets its letter, with a prime for each new cadence it ends with (a, a′, a″).
 */
export function phraseLetters(phrases: readonly PhraseInfo[]): string[] {
  const seen = new Map<string, { letter: string; cadences: Cadence[] }>();
  return phrases.map((ph) => {
    let entry = seen.get(ph.opening);
    if (!entry) {
      entry = { letter: String.fromCharCode(97 + seen.size), cadences: [] };
      seen.set(ph.opening, entry);
    }
    let j = entry.cadences.indexOf(ph.cadence);
    if (j < 0) j = entry.cadences.push(ph.cadence) - 1;
    return `${entry.letter}${PRIMES[j] ?? `^${String(j)}`}`;
  });
}

export const PHRASE_FORMS = [
  'repeatedPhrase',
  'parallelPeriod',
  'contrastingPeriod',
  'phraseGroup',
  'phraseChain',
  'asymmetricalPeriod',
  'doublePeriod',
  'repeatedPeriod',
] as const;
export type PhraseForm = (typeof PHRASE_FORMS)[number];

export const PHRASE_FORM_NAMES: Record<PhraseForm, string> = {
  repeatedPhrase: 'Repeated phrase',
  parallelPeriod: 'Parallel period',
  contrastingPeriod: 'Contrasting period',
  phraseGroup: 'Phrase group',
  phraseChain: 'Phrase chain',
  asymmetricalPeriod: 'Asymmetrical period',
  doublePeriod: 'Double period',
  repeatedPeriod: 'Repeated period',
};

const sameStart = (ps: readonly PhraseInfo[]) => new Set(ps.map((p) => p.opening)).size < ps.length;

/** What the phrases make together (book §13.8's table), or null if none of the book's forms fits. */
export function classifyPhrases(phrases: readonly PhraseInfo[]): PhraseForm | null {
  const n = phrases.length;
  if (n < 2) return null;
  const [p1, p2, p3, p4] = phrases;
  const r = phrases.map((p) => conclusiveness(p.cadence));
  const last = phrases.at(-1) as PhraseInfo;
  const rLast = r.at(-1) as number;
  if (n === 2 && p1 && p2 && p1.opening === p2.opening && p1.cadence === p2.cadence)
    return 'repeatedPhrase';
  if (n === 4 && p1 && p2 && p3 && p4 && p3.opening === p1.opening) {
    // A period, then again: the second phrase already ends as the fourth does (book §13.5.1).
    const [r1, r2, r3, r4] = r as [number, number, number, number];
    if (p2.cadence === p4.cadence && r2 > r1 && r4 > r3) return 'repeatedPeriod';
    if (r4 > Math.max(r1, r2, r3)) return 'doublePeriod';
  }
  if (last.cadence === 'hc') return sameStart(phrases) ? 'phraseGroup' : 'phraseChain';
  if (n === 2 && p1 && p2 && rLast > (r[0] as number))
    return p1.opening === p2.opening ? 'parallelPeriod' : 'contrastingPeriod';
  if (n === 3 && rLast > Math.max(...r.slice(0, -1))) return 'asymmetricalPeriod';
  return null;
}

const list = (cs: readonly Cadence[]) => cs.map((c) => CADENCE_ABBR[c]).join(', ');

/** Why the phrases make the form they do: their cadences, their letters, then the rule that decides. */
export function explainForm(phrases: readonly PhraseInfo[]): string {
  const form = classifyPhrases(phrases);
  const cs = phrases.map((p) => p.cadence);
  const letters = phraseLetters(phrases).join(' ');
  const head = `${String(phrases.length)} phrases, ending ${list(cs)}: ${letters}.`;
  const [c1, c2] = cs;
  const last = CADENCE_ABBR[cs.at(-1) as Cadence];
  switch (form) {
    case 'repeatedPhrase':
      return `${head} The second phrase is the first again, cadence and all, so the second cadence is no more conclusive than the first: a repeated phrase, not a period.`;
    case 'parallelPeriod':
    case 'contrastingPeriod':
      return `${head} The second ends more conclusively (${last} after ${CADENCE_ABBR[c1 as Cadence]}), so they make a period: an antecedent and its consequent. They ${form === 'parallelPeriod' ? 'begin alike, so it’s a parallel period' : 'begin differently, so it’s a contrasting period'}.`;
    case 'phraseGroup':
    case 'phraseChain':
      return `${head} It ends with a half cadence, so it isn’t a period: nothing answers it. Its phrases ${form === 'phraseGroup' ? 'begin alike, so it’s a phrase group' : 'all begin differently, so it’s a phrase chain'}.`;
    case 'asymmetricalPeriod':
      return `${head} The last phrase ends more conclusively than the other two (${last}), so it’s a period of three phrases, with antecedents and consequents unequal in number: an asymmetrical period.`;
    case 'doublePeriod':
      return `${head} Four phrases in two pairs, the second beginning as the first did. The second pair ends with ${aCadence(cs.at(-1) as Cadence, true)}, more conclusive than any cadence before it, so it answers the first pair’s ${CADENCE_ABBR[c2 as Cadence]}: an antecedent group and a consequent group, a double period.`;
    case 'repeatedPeriod':
      return `${head} The second phrase already ends with ${aCadence(c2 as Cadence, true)}, as the fourth does, so the first pair is a whole period, and the second pair repeats it: a repeated period, not a double period.`;
    case null:
      return `${head} The last cadence is no more conclusive than the first, so it isn’t a period; it doesn’t end on a half cadence, so it isn’t a phrase group or chain either.`;
  }
}
