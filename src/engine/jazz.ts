/**
 * Jazz chords (book ch. 31, M9a): symbols with extensions and alterations, what notes they hold, and which
 * chords a set of held notes could be. A module of its own, next to `chord.ts` (DECISIONS "M9 decisions"): a
 * jazz chord is a list of members counted from the major scale of its root (1 3 5 ♭7 9 ♯11), not one of a
 * fixed set of qualities, and has no Roman numeral or figured bass.
 *
 * Reading a symbol follows §31.1–31.3:
 * - a number above 7 brings every odd member below it (C13 = 1 3 5 ♭7 9 11 13; C9(13) leaves the 11th out);
 * - "Δ"/"maj" makes the 7th major, never the 9th, 11th or 13th; "m"/"–" makes the 3rd minor;
 * - "sus" puts the 4th in place of the 3rd (and of the 11th); "add" adds a note without a 7th;
 * - an altered 5th or 9th replaces the plain one; ♯11 sits beside the 5th; ♭13 keeps the 5th, ♯5 doesn't.
 *
 * Two spellings: `tones` by the rule (♯9 of C is D♯), `shown` as the book prints it, easier to read because the
 * accidentals agree (E♭). Both are right, and `acceptsSpelling` takes either.
 */
import { intervalSemitones, type SpelledInterval, transpose } from './interval';
import { C_MAJOR, isInKey, type KeyContext } from './key';
import {
  formatPitchName,
  midiToPitchCandidates,
  mod,
  parsePitchName,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
  samePitchName,
  spellMidiWithLetter,
} from './pitch';

/** A chord member, counted from the major scale on the root: { number: 9, alter: 1 } is the ♯9. */
export interface JazzMember {
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 9 | 11 | 13;
  alter: number;
}

export interface JazzChord {
  root: PitchName;
  /** The symbol after the root, in the book's style: "9(13)", "m7(♭5)", "Δ9". */
  suffix: string;
  symbol: string;
  /** Root first, then upwards: 3rd (or sus 4th), 5th, 6th or 7th, 9th, 11th, 13th. */
  members: JazzMember[];
  /** The members' notes by the rule, in the same order. */
  tones: PitchName[];
  /** The same notes as usually written: ♯9 as ♭10, ♯5 as ♭6 on a dominant, no double accidentals. */
  shown: PitchName[];
}

const PERFECT = new Set([1, 4, 5, 11]);

/** "♯9", "♭7", "3". */
export function memberName(m: JazzMember): string {
  const sign = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯' }[m.alter] ?? '';
  return `${sign}${String(m.number)}`;
}

/** In words: "minor 7th", "sharp 9th", "root". */
export function memberWords(m: JazzMember): string {
  if (m.number === 1) return 'root';
  const nth = `${String(m.number)}${m.number === 2 ? 'nd' : m.number === 3 ? 'rd' : 'th'}`;
  if (m.number === 3 || m.number === 7)
    return `${{ [-2]: 'diminished', [-1]: 'minor', 0: 'major' }[m.alter] ?? ''} ${nth}`;
  return m.alter === 0 ? nth : `${m.alter > 0 ? 'sharp' : 'flat'} ${nth}`;
}

function memberInterval(m: JazzMember): SpelledInterval {
  const quality = PERFECT.has(m.number)
    ? ({ [-1]: 'd', 0: 'P', 1: 'A' } as const)[m.alter]
    : ({ [-2]: 'd', [-1]: 'm', 0: 'M', 1: 'A' } as const)[m.alter];
  if (!quality) throw new RangeError(`No such chord member: ${memberName(m)}`);
  return { number: m.number, quality };
}

/** Semitones above the root, within an octave. */
const offsetOf = (m: JazzMember) => mod(intervalSemitones(memberInterval(m)), 12);

function toneOf(root: PitchName, m: JazzMember): PitchName {
  const { letter, accidental } = transpose({ ...root, octave: 4 }, memberInterval(m), 'up');
  return { letter, accidental };
}

/** The plainest name for a note: no double accidentals. */
function simplest(p: PitchName): PitchName {
  if (Math.abs(p.accidental) < 2) return p;
  const c = midiToPitchCandidates(60 + pitchClass(p))[0];
  return c ? { letter: c.letter, accidental: c.accidental } : p;
}

/** The same sound under its other usual name: ♯9 = ♭3 (♭10), ♯5 = ♭6, ♯11 = ♭5 and back (C°7 with an F♯). */
const OTHER_NAMES: Partial<Record<string, JazzMember>> = {
  '♯9': { number: 3, alter: -1 },
  '♯5': { number: 6, alter: -1 },
  '♯11': { number: 5, alter: -1 },
  '♭5': { number: 4, alter: 1 },
};

function respelled(root: PitchName, m: JazzMember): PitchName | null {
  const other = OTHER_NAMES[memberName(m)];
  return other ? toneOf(root, other) : null;
}

/**
 * How the book prints a member (§31.3–31.5). `augmented`: the symbol names an augmented triad (C+7), whose 5th
 * keeps its own letter, G♯, as the book's does; C7(♯5), a dominant with its 5th altered, is written with A♭.
 */
function shownTone(
  root: PitchName,
  m: JazzMember,
  all: readonly JazzMember[],
  augmented: boolean,
): PitchName {
  const dominant =
    all.some((x) => x.number === 3 && x.alter === 0) &&
    all.some((x) => x.number === 7 && x.alter === -1);
  const sharpNine = all.some((x) => x.number === 9 && x.alter === 1);
  const agree =
    dominant &&
    m.alter === 1 &&
    !(augmented && m.number === 5) &&
    (m.number === 9 || m.number === 5 || (m.number === 11 && sharpNine));
  const rule = toneOf(root, m);
  const other = agree ? respelled(root, m) : null;
  // A natural is easier still: the ♯9 of A♭ stays B, not C♭ (the book's D♭7(♯9) has E, not F♭).
  return simplest(other && Math.abs(other.accidental) <= Math.abs(rule.accidental) ? other : rule);
}

// ── Symbols ───────────────────────────────────────────────────────────────────────────────────────

const ORDER = [1, 3, 4, 5, 6, 7, 2, 9, 11, 13];
const sortMembers = (ms: JazzMember[]) =>
  [...ms].sort((a, b) => ORDER.indexOf(a.number) - ORDER.indexOf(b.number) || a.alter - b.alter);

/** Plain characters and other spellings of the same signs, so "C7#9", "C-7" and "Cmaj9" all read. */
function normalise(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, '')
    .replace(/[−–]/g, '-')
    .replace(/[△∆^]/g, 'Δ')
    .replace(/#/g, '♯')
    .replace(/Ø/g, 'ø')
    .replace(/º/g, '°');
}

/**
 * Parse a jazz chord symbol: "Dm9", "G7(♯9,♯5)", "CΔ9", "F13sus(♭9)", "C6/9", "B♭7#11". The bass is the root:
 * like the chapter, this has no slash chords. Throws, saying what it couldn't read.
 */
export function parseJazzSymbol(text: string): JazzChord {
  const match = /^([A-Ga-g](?:𝄪|𝄫|##|bb(?!\d)|♯|♭|#|b|x)?)(.*)$/u.exec(text.trim());
  if (!match) throw new Error(`"${text}" doesn't start with a note name.`);
  return makeJazzChord(parsePitchName(match[1] as string), match[2] as string);
}

/** The chord on a root, from what comes after the root in its symbol. */
export function makeJazzChord(root: PitchName, suffixText: string): JazzChord {
  const { members, suffix } = readSuffix(suffixText);
  return {
    root: { letter: root.letter, accidental: root.accidental },
    suffix,
    symbol: formatPitchName(root) + suffix,
    members,
    tones: members.map((m) => toneOf(root, m)),
    shown: members.map((m) => shownTone(root, m, members, suffix.startsWith('+'))),
  };
}

function readSuffix(text: string): { members: JazzMember[]; suffix: string } {
  const fail = (why: string): never => {
    throw new Error(`Can't read "${text}" as a chord: ${why}`);
  };
  let rest = normalise(text);
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(rest);
    if (m) rest = rest.slice(m[0].length);
    return m;
  };

  // The triad. "min"/"maj" before "m"/"M". Right after the root "-" is minor (C-9 = Cm9), except C-5, a triad with
  // a ♭5; after a number or in brackets it's a flat (C7-9, C(-9)). "+9" is an alteration.
  let triad: '' | 'm' | 'dim' | '+' | 'ø' = '';
  if (take(/^ø/)) triad = 'ø';
  else if (take(/^(?:dim|°|o(?=7|$|\())/)) triad = 'dim';
  else if (take(/^(?:aug|\+(?!9|11|13|5))/)) triad = '+';
  else if (take(/^(?:[Mm][Ii][Nn]|MIN|[Mm][Ii]|m(?!a)|-(?!5))/)) triad = 'm';

  // "Δ7", "maj9", "(maj7)", or a bare Δ for Δ7.
  const major = take(/^\(?(?:[Mm][Aa][Jj]|[Mm][Aa]|M|Δ)(7|9|11|13)?\)?/);
  const number = major
    ? (major[1] ?? (major[0].includes('Δ') ? '7' : ''))
    : (take(/^(?:6\/9|69|6|7|9|11|13)/)?.[0] ?? (triad === 'ø' ? '7' : ''));
  const sixNine = number === '6/9' || number === '69';
  const top = sixNine || number === '6' || number === '' ? 0 : Number(number);

  const sus = take(/^sus(4|2)?/);
  const susNote = sus ? (sus[1] === '2' ? 2 : 4) : 0;
  if (/^alt/.test(rest))
    fail('"alt" leaves open which 5th and 9th are altered. Write them out, e.g. 7(♯9,♯5).');

  // Alterations and added notes, in brackets or not, "add" or not.
  const extras: { number: number; alter: number }[] = [];
  let added = false;
  while (rest !== '') {
    if (take(/^[(),/]/)) continue;
    if (take(/^add/)) {
      added = true;
      continue;
    }
    const late = take(/^(?:Δ|[Mm][Aa][Jj]|[Mm][Aa]|M)7/);
    if (late) {
      extras.push({ number: 7, alter: 0 });
      continue;
    }
    const lateSus = take(/^sus4?/);
    if (lateSus)
      return readSuffix(
        normalise(text)
          .replace(/sus4?/, '')
          .replace(/^([^(♯♭+-]*)/, '$1sus'),
      );
    const e = take(/^([♯♭+-]|b)?(13|11|9|6|5|4|2)/);
    if (!e) fail(`I don't know "${rest}".`);
    else {
      const sign = e[1];
      extras.push({
        number: Number(e[2]),
        alter: sign === undefined ? 0 : sign === '♯' || sign === '+' ? 1 : -1,
      });
    }
  }

  const minor = triad === 'm' || triad === 'dim' || triad === 'ø';
  const members = new Map<number, JazzMember[]>();
  const set = (n: JazzMember['number'], alter = 0) => members.set(n, [{ number: n, alter }]);
  set(1);
  if (susNote === 4) set(4);
  else if (susNote === 2) set(2);
  else set(3, minor ? -1 : 0);
  set(5, triad === 'dim' || triad === 'ø' ? -1 : triad === '+' ? 1 : 0);
  if (sixNine || number === '6') set(6);
  if (sixNine) set(9);
  if (top >= 7) set(7, major ? 0 : triad === 'dim' ? -2 : -1);
  if (top >= 9) set(9);
  if (top >= 11 && susNote !== 4) set(11);
  if (top >= 13) set(13);

  const altered = new Set<number>();
  for (const x of extras) {
    const seventh = members.has(7);
    let n = x.number;
    // An added 2nd, 4th or 6th is written as the 9th, 11th or 13th, except the plain 6th of a chord without a 7th.
    if (n === 2) n = 9;
    if (n === 4) n = 11;
    if (n === 6 && seventh) n = 13;
    if (n === 5 && x.alter === 0) fail('the 5th is already there; only ♯5 and ♭5 are written.');
    if (n === 11 && x.alter < 0) fail('♭11 would be the major 3rd.');
    if (n === 13 && x.alter > 0) fail('♯13 would be the minor 7th.');
    if (n === 9 && x.alter === 0 && members.has(9)) fail('the 9th is already there.');
    const key = n as JazzMember['number'];
    const entry: JazzMember = { number: key, alter: x.alter };
    // ♭9 and ♯9 may come together; otherwise an altered note replaces the plain one.
    if (n === 9 && altered.has(9) && x.alter !== 0)
      members.set(9, [...(members.get(9) ?? []), entry]);
    else members.set(key, [entry]);
    if (x.alter !== 0) altered.add(n);
  }
  const list = sortMembers([...members.values()].flat());
  if (new Set(list.map(memberName)).size !== list.length) fail('a note is written twice.');
  if (new Set(list.map(offsetOf)).size !== list.length)
    fail('two of its notes are the same key on the piano.');
  return {
    members: list,
    suffix: writeSuffix(list, triad, number, susNote, extras, !!major, added),
  };
}

/** The symbol in the book's style, whatever style it was typed in. */
function writeSuffix(
  members: readonly JazzMember[],
  triad: '' | 'm' | 'dim' | '+' | 'ø',
  number: string,
  susNote: number,
  extras: readonly { number: number; alter: number }[],
  major: boolean,
  added: boolean,
): string {
  const six = number === '69' ? '6/9' : number;
  const seventh = members.find((m) => m.number === 7);
  const base =
    triad === 'ø'
      ? `m${six}`
      : triad === 'dim'
        ? six === '7' && !major
          ? '°7'
          : `dim${major ? '' : six}`
        : `${triad}${major && six ? 'Δ' : ''}${six}`;
  const list: string[] = [];
  // Higher numbers first, as the book stacks them: 7(♯9,♭5).
  const sorted = [...extras]
    .filter((x) => x.number !== 7)
    .sort((a, b) => b.number - a.number || b.alter - a.alter);
  for (const x of sorted) {
    const n = seventh
      ? ({ 2: 9, 4: 11, 6: 13 }[x.number] ?? x.number)
      : x.number === 2
        ? 9
        : x.number === 4
          ? 11
          : x.number;
    list.push(memberName({ number: n as JazzMember['number'], alter: x.alter }));
  }
  if (triad === 'ø') list.push('♭5');
  if (triad === 'dim' && seventh?.alter === 0) list.unshift('Δ7');
  const sus = susNote === 4 ? 'sus' : susNote === 2 ? 'sus2' : '';
  const add =
    !seventh &&
    list.length > 0 &&
    (added || !list.every((l) => l.endsWith('5'))) &&
    triad !== 'dim';
  return base + sus + (list.length > 0 ? `(${add ? 'add' : ''}${list.join(',')})` : '');
}

/** Is `p` this member, under either of its usual names? */
export function acceptsSpelling(chord: JazzChord, index: number, p: PitchName): boolean {
  const m = chord.members[index];
  if (!m) return false;
  const names = [chord.tones[index], chord.shown[index], respelled(chord.root, m)];
  return names.some((n) => !!n && (samePitchName(n, p) || samePitchName(simplest(n), p)));
}

// ── The book's chord list ─────────────────────────────────────────────────────────────────────────

/** The chords of §31.4, by family, in the book's order; each a suffix `makeJazzChord` reads. */
export const JAZZ_FAMILIES = [
  {
    id: 'added',
    name: 'Triads with added notes',
    suffixes: ['6', 'm6', '(add9)', 'm(add9)', '6/9', 'm6/9'],
  },
  { id: 'dominant', name: 'Dominant sevenths', suffixes: ['7', '9', '9(♯11)', '9(13)', '13(♯11)'] },
  {
    id: 'major',
    name: 'Major sevenths',
    suffixes: ['Δ7', 'Δ9', 'Δ9(♯11)', 'Δ13(♯11)', 'Δ7(♯5)', 'Δ7(♭5)'],
  },
  {
    id: 'minor',
    name: 'Minor sevenths',
    suffixes: ['m7', 'm9', 'm11', 'm7(11)', 'm13', 'm13(♯11)'],
  },
  { id: 'halfDim', name: 'Half-diminished sevenths', suffixes: ['m7(♭5)', 'm9(♭5)', 'm11(♭5)'] },
  {
    id: 'sus',
    name: 'Sus chords',
    suffixes: ['sus', '7sus', '9sus', '13sus', '7sus(♭9)', '13sus(♭9)'],
  },
  {
    id: 'altered',
    name: 'Altered dominants',
    suffixes: ['7(♭5)', '7(♯5)', '7(♭9)', '7(♯9)', '7(♯9,♭5)', '7(♯9,♯5)', '7(♭9,♯5)', '7(♭9,♭5)'],
  },
  {
    id: 'other',
    name: 'Other chords',
    suffixes: ['mΔ7', 'mΔ9', 'dim', '°7', 'dim(Δ7)', '7(♯11,♯9)'],
  },
] as const;

export type JazzFamily = (typeof JAZZ_FAMILIES)[number]['id'];
export const JAZZ_SUFFIXES: readonly string[] = JAZZ_FAMILIES.flatMap((f) => [...f.suffixes]);

export function familyOf(suffix: string): JazzFamily | undefined {
  return JAZZ_FAMILIES.find((f) => (f.suffixes as readonly string[]).includes(suffix))?.id;
}

// ── Which chord is it? ────────────────────────────────────────────────────────────────────────────

export interface JazzReading {
  chord: JazzChord;
  /** Members that aren't held: "root", "5". */
  missing: string[];
  /** The held notes, lowest first, spelled as this chord's. */
  pitches: Pitch[];
  /** The root is the lowest note. */
  rootInBass: boolean;
}

/**
 * Chords the namer knows beyond the book's list: every note of an 11th or 13th chord, other alterations, and
 * what's left when a voicing leaves its 9th out.
 */
export const NAMER_SUFFIXES: readonly string[] = [
  ...JAZZ_SUFFIXES,
  '11',
  '13',
  'Δ11',
  'Δ13',
  'mΔ11',
  '7(♯11)',
  'Δ7(♯11)',
  '9(♯5)',
  '7(♭13)',
  '7(♭9,♭13)',
  '13(♭9)',
  '13(♯9)',
  '7(♯11,13)',
  '7(13)',
  'm9(13)',
  'Δ9(13)',
  'Δ7(13)',
  '7(♭9,13)',
  '7(♯9,13)',
];

const NAMER_TYPES = NAMER_SUFFIXES.map((suffix) => {
  const { members } = readSuffix(suffix);
  return { suffix, members, offsets: members.map(offsetOf) };
});

/** The root's name that gives the chord the fewest accidentals, preferring the key's own notes. */
function bestRoot(pc: number, suffix: string, key: KeyContext): JazzChord {
  const options = midiToPitchCandidates(60 + pc)
    .filter((p) => Math.abs(p.accidental) <= 1)
    .map(({ letter, accidental }) => makeJazzChord({ letter, accidental }, suffix));
  const cost = (c: JazzChord) =>
    c.tones.reduce((sum, t) => sum + Math.abs(t.accidental) + (isInKey(t, key) ? 0 : 0.5), 0) +
    (isInKey(c.root, key) ? 0 : 1);
  return options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

/**
 * The jazz chords that held notes could be, likeliest first. Every note must belong to the chord, and the
 * chord's 3rd (or sus 4th), 6th or 7th, and every extension and altered note must be held; only the root and a
 * perfect 5th may be left out, as in voicings (§31.7). Without its root a chord needs at least three notes held.
 */
export function identifyJazz(midis: readonly number[], key: KeyContext = C_MAJOR): JazzReading[] {
  const held = [...new Set(midis)].sort((a, b) => a - b);
  const pcs = [...new Set(held.map((m) => mod(m, 12)))];
  const bass = held[0];
  if (pcs.length < 3 || bass === undefined) return [];
  const found: { reading: JazzReading; cost: number }[] = [];
  for (let rootPc = 0; rootPc < 12; rootPc++) {
    const relative = new Set(pcs.map((pc) => mod(pc - rootPc, 12)));
    for (const t of NAMER_TYPES) {
      if (![...relative].every((r) => t.offsets.includes(r))) continue;
      const missing = t.members.filter((_, i) => !relative.has(t.offsets[i] as number));
      if (!missing.every((m) => m.number === 1 || (m.number === 5 && m.alter === 0))) continue;
      const rootless = missing.some((m) => m.number === 1);
      // A triad or sixth chord without its root is just some other chord's notes.
      if (rootless && !t.members.some((m) => m.number === 7)) continue;
      if (missing.length > 0 && t.members.length < 4) continue;
      const chord = bestRoot(rootPc, t.suffix, key);
      const pitches = held.map((m) => {
        const i = t.offsets.indexOf(mod(m - rootPc, 12));
        const tone = chord.shown[i] as PitchName;
        return spellMidiWithLetter(m, tone.letter) as Pitch;
      });
      const rootInBass = mod(bass, 12) === rootPc;
      const cost =
        // A chord standing on its root comes before any inversion, however many notes it alters or leaves out.
        (rootless ? 12 : rootInBass ? 0 : 10) +
        (missing.some((m) => m.number === 5) ? 1 : 0) +
        t.members.filter((m) => m.alter !== 0 && m.number !== 3 && m.number !== 7).length * 0.75 +
        (familyOf(t.suffix) === undefined ? 0.25 : 0) +
        (isInKey(chord.root, key) ? 0 : 0.5);
      found.push({
        reading: {
          chord,
          missing: missing.map((m) => (m.number === 1 ? 'root' : '5th')),
          pitches,
          rootInBass,
        },
        cost,
      });
    }
  }
  return found.sort((a, b) => a.cost - b.cost).map((f) => f.reading);
}

/** "dominant 7th with a flat 9th…": the chord's members in words, for the namer and feedback. */
export function describeMembers(chord: JazzChord): string {
  return chord.members
    .map((m, i) => `${formatPitchName(chord.shown[i] as PitchName)} (${memberName(m)})`)
    .join(', ');
}

/** The chord stacked upwards from a root in the given octave, spelled as shown. */
export function stackJazzChord(chord: JazzChord, octave = 4): Pitch[] {
  const root: Pitch = { ...chord.root, octave };
  const base = pitchToMidi(root);
  return chord.members.map((m, i) => {
    // An added 9th sits inside the triad, as the book writes C(add9); other 9ths above the 7th or 6th.
    const inside = m.number === 9 && !chord.members.some((x) => x.number === 7 || x.number === 6);
    const semitones = intervalSemitones(memberInterval(m)) - (inside ? 12 : 0);
    return spellMidiWithLetter(base + semitones, (chord.shown[i] as PitchName).letter) as Pitch;
  });
}
