/**
 * Form in popular music (book ch. 12, M8b): sections as bars of chords (Roman numerals), whether a section is
 * harmonically open or closed, the 12-bar blues, and which form a list of sections makes: simple or contrasting
 * verse–chorus, AABA, ABAC, or 12-bar blues.
 *
 * A bar is one chord, or two split evenly with a hyphen ("ii-V"). A section's `kind` says what it is
 * ("verse", or "a", "b", "c" in the 32-bar forms); the forms go by kinds, and the explanations by the chords,
 * which is what a listener or reader actually has.
 */
import type { KeyContext } from './key';
import { samePitchName } from './pitch';
import { parseRoman } from './roman';

export const SECTION_KINDS = [
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'postchorus',
  'bridge',
  'a',
  'b',
  'c',
  'blues',
  'outro',
] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

export const SECTION_NAMES: Record<SectionKind, string> = {
  intro: 'Intro',
  verse: 'Verse',
  prechorus: 'Pre-chorus',
  chorus: 'Chorus',
  postchorus: 'Post-chorus',
  bridge: 'Bridge',
  a: 'A',
  b: 'B',
  c: 'C',
  blues: 'Chorus',
  outro: 'Outro',
};

export interface PopSection {
  kind: SectionKind;
  /** As shown: "Verse 2", "A", "B (bridge)". */
  name: string;
  /** One entry a bar: "I", "ii-V". */
  bars: string[];
}

export const POP_FORMS = [
  'verseChorusSimple',
  'verseChorusContrasting',
  'aaba',
  'abac',
  'twelveBarBlues',
] as const;
export type PopForm = (typeof POP_FORMS)[number];

export const POP_FORM_NAMES: Record<PopForm, string> = {
  verseChorusSimple: 'Simple verse–chorus',
  verseChorusContrasting: 'Contrasting verse–chorus',
  aaba: 'AABA',
  abac: 'ABAC',
  twelveBarBlues: '12-bar blues',
};

/** A bar's chords: "ii-V" → ["ii", "V"]. */
export const barChords = (bar: string) => bar.split('-');

/** A numeral without its 7th: blues chords are often all dominant 7ths ("I7"), and the form doesn't change. */
const plain = (numeral: string) => numeral.replace(/7$/, '');

/**
 * The 12-bar blues (book §12.4: I I I I | IV IV I I | V IV I I), allowing the usual variants: IV in bar 2 (the
 * "quick change") and V in bar 12 (a turnaround back to the start), as Wikipedia's "Twelve-bar blues" gives them.
 */
export function isTwelveBarBlues(bars: readonly string[]): boolean {
  if (bars.length !== 12) return false;
  const allowed = [
    ['I'],
    ['I', 'IV'],
    ['I'],
    ['I'],
    ['IV'],
    ['IV'],
    ['I'],
    ['I'],
    ['V'],
    ['IV'],
    ['I'],
    ['I', 'V'],
  ];
  return bars.every((b, i) => {
    const chords = barChords(b);
    return chords.length === 1 && (allowed[i] ?? []).includes(plain(chords[0] as string));
  });
}

/** The section's last chord. */
export const lastChord = (s: Pick<PopSection, 'bars'>) =>
  barChords(s.bars.at(-1) ?? '').at(-1) ?? '';

/** A 12-bar blues with IV in bar 2. */
export const hasQuickChange = (bars: readonly string[]) =>
  isTwelveBarBlues(bars) && plain(bars[1] ?? '') === 'IV';

/** A 12-bar blues with V in bar 12, leading back to the top. */
export const hasTurnaround = (bars: readonly string[]) =>
  isTwelveBarBlues(bars) && plain(bars[11] ?? '') === 'V';

const endsOnTonic = (s: Pick<PopSection, 'bars'>, k: KeyContext) => {
  const chord = parseRoman(plain(lastChord(s)), k);
  return !!chord && samePitchName(chord.root, k.tonic);
};

/**
 * Closed: the section ends on the tonic. Open: on anything else, usually V (book §12.5). A blues chorus with a
 * turnaround is closed too: its harmony closes on I in bar 11, and the V in bar 12 is a link back to the top, not
 * an ending (Open Music Theory, as the lesson on open and closed sections says).
 */
export function isClosed(s: Pick<PopSection, 'bars'>, k: KeyContext): boolean {
  return endsOnTonic(s, k) || hasTurnaround(s.bars);
}

export function explainOpenClosed(s: PopSection, k: KeyContext): string {
  const last = lastChord(s);
  if (!endsOnTonic(s, k) && hasTurnaround(s.bars))
    return `It closes on I in bar 11; the ${last} in bar 12 is a turnaround, a link back to the top rather than an ending, so it’s closed.`;
  return isClosed(s, k)
    ? `It ends on ${last}, the tonic, so it’s closed: it could end the song.`
    : `It ends on ${last}, not I, so it’s open: it leans on into the next section.`;
}

/** Letters for the sections by their chords: the same bars get the same letter. */
export function chordLetters(sections: readonly Pick<PopSection, 'bars'>[]): string[] {
  const seen: string[] = [];
  return sections.map((s) => {
    const id = s.bars.join(' ');
    let i = seen.indexOf(id);
    if (i < 0) i = seen.push(id) - 1;
    return String.fromCharCode(65 + i);
  });
}

const sameBars = (a: PopSection, b: PopSection) => a.bars.join(' ') === b.bars.join(' ');

/** The form the sections make, by their kinds, or null if none of the book's forms. */
export function classifyPopForm(sections: readonly PopSection[]): PopForm | null {
  if (sections.length > 0 && sections.every((s) => s.kind === 'blues' && isTwelveBarBlues(s.bars)))
    return 'twelveBarBlues';
  const verse = sections.find((s) => s.kind === 'verse');
  const chorus = sections.find((s) => s.kind === 'chorus');
  if (verse && chorus)
    return sameBars(verse, chorus) ? 'verseChorusSimple' : 'verseChorusContrasting';
  const letters = sections
    .filter((s) => s.kind === 'a' || s.kind === 'b' || s.kind === 'c')
    .map((s) => s.kind)
    .join('');
  // AABA, also with an A dropped on a repeat (AABAABA, AABABA: book §12.2).
  if (/^aaba(a?aba)?$/.test(letters)) return 'aaba';
  if (letters === 'abac') return 'abac';
  return null;
}

/** Why the sections make the form they do, from what's on the page: lengths, chords, and the kinds. */
export function explainPopForm(sections: readonly PopSection[]): string {
  const form = classifyPopForm(sections);
  const letters = chordLetters(sections).join(' ');
  const lengths = [...new Set(sections.map((s) => s.bars.length))];
  const size =
    lengths.length === 1
      ? `${String(sections.length)} section${sections.length === 1 ? '' : 's'} of ${String(lengths[0])} bars`
      : `${String(sections.length)} sections`;
  switch (form) {
    case 'twelveBarBlues': {
      const which = (has: (bars: readonly string[]) => boolean) => {
        const at = sections.flatMap((s, i) => (has(s.bars) ? [i + 1] : []));
        if (at.length === 0) return null;
        if (sections.length === 1) return '';
        return at.length === sections.length
          ? ' in every chorus'
          : ` in chorus ${at.map(String).join(' and ')}`;
      };
      const quick = which(hasQuickChange);
      const turn = which(hasTurnaround);
      const variants = [
        quick === null ? '' : ` A quick change (IV in bar 2)${quick}.`,
        turn === null ? '' : ` A turnaround (V in bar 12, leading back to the top)${turn}.`,
      ].join('');
      return `${size}, each 12 bars: I for four bars, IV for two, I for two, then V, IV and I. That’s the 12-bar blues, each time through called a chorus.${variants}`;
    }
    case 'aaba':
      return `${size}. By their chords they go ${letters}: one section comes back three times, closed, around a contrasting one that ends open (the bridge, or middle eight): AABA, the 32-bar song form.`;
    case 'abac':
      return `${size}. By their chords they go ${letters}: the first section comes back after the second, but the last is new and ends closed: ABAC.`;
    case 'verseChorusSimple':
      return `The verse and the chorus have the same chords (${sections[0]?.bars.join(' ') ?? ''}); only the melody (and the words) tell them apart: a simple verse–chorus form.`;
    case 'verseChorusContrasting':
      return `${size}. By their chords they go ${letters}: a cycle that comes round again, verse${sections.some((s) => s.kind === 'prechorus') ? ', pre-chorus' : ''} and chorus. The verse and chorus have different chords, so it’s a contrasting verse–chorus form.`;
    case null:
      return `${size}, going ${letters} by their chords: none of the book’s forms.`;
  }
}
