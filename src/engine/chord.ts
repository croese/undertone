/**
 * Chord identification and chord symbols (PLAN §4–5, book ch. 6 and 8).
 *
 * `identifyChord` takes what was played (MIDI numbers) or written (spelled pitches) and returns every
 * reading that fits, best first. The Live Namer shows the first and lists the rest as alternatives.
 *
 * How it works: for each note as a possible root, compare the other notes' distances from it with each
 * chord template (major triad = root, M3, P5 …). A template that matches gives a reading. The reading is
 * then *spelled* by stacking the template's spelled intervals on a spelled root (so the 3rd of D♯ is F𝄪,
 * never G), choosing the root spelling that best fits the key (PLAN §5 strategy 2).
 */

import { intervalSemitones, parseInterval, type SpelledInterval, transpose } from './interval';
import { C_MAJOR, degreeNote, isInKey, type KeyContext } from './key';
import {
  formatPitchName,
  MAX_ACCIDENTAL,
  midiToPitchCandidates,
  mod,
  type Pitch,
  type PitchName,
  parsePitchName,
  pitchClass,
  pitchToMidi,
  samePitchName,
  spellMidiWithLetter,
} from './pitch';

export type ChordQuality =
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'sus2'
  | 'sus4'
  | 'dom7'
  | 'maj7'
  | 'min7'
  | 'hdim7'
  | 'dim7'
  | 'minMaj7'
  | 'aug7'
  | 'augMaj7'
  | 'dom7sus4'
  | 'maj6'
  | 'min6'
  /** Lead-sheet "A7(♭5)": how the book writes a French augmented sixth as a symbol (§21.4). */
  | 'dom7b5'
  /** Augmented sixth chords (book ch. 21), spelled from ♭6̂: they exist only in a key (see `AUGMENTED_SIXTHS`). */
  | 'it6'
  | 'fr6'
  | 'ger6'
  | 'enGer6';

interface ChordTemplate {
  quality: ChordQuality;
  intervals: readonly string[];
  /** Lead-sheet suffix after the root (book ch. 6.2 and 8). */
  suffix: string;
  /**
   * 0 for the triads and sevenths of the book's ch. 6–8; 1 for sus and sixth chords, which are named
   * after them when the same notes fit both (C–E–G–A is Am7/C first, then C6).
   */
  rank: number;
  /**
   * Only read in a key, from written notes spelled this way (the augmented sixths): their notes alone are
   * a dominant seventh or 7(♭5), which is how they're named without a key.
   */
  keyed?: boolean;
}

const TEMPLATES: readonly ChordTemplate[] = [
  { quality: 'maj', intervals: ['P1', 'M3', 'P5'], suffix: '', rank: 0 },
  { quality: 'min', intervals: ['P1', 'm3', 'P5'], suffix: 'm', rank: 0 },
  { quality: 'dim', intervals: ['P1', 'm3', 'd5'], suffix: '°', rank: 0 },
  { quality: 'aug', intervals: ['P1', 'M3', 'A5'], suffix: '+', rank: 0 },
  { quality: 'dom7', intervals: ['P1', 'M3', 'P5', 'm7'], suffix: '7', rank: 0 },
  { quality: 'maj7', intervals: ['P1', 'M3', 'P5', 'M7'], suffix: 'maj7', rank: 0 },
  { quality: 'min7', intervals: ['P1', 'm3', 'P5', 'm7'], suffix: 'm7', rank: 0 },
  { quality: 'hdim7', intervals: ['P1', 'm3', 'd5', 'm7'], suffix: 'ø7', rank: 0 },
  { quality: 'dim7', intervals: ['P1', 'm3', 'd5', 'd7'], suffix: '°7', rank: 0 },
  { quality: 'minMaj7', intervals: ['P1', 'm3', 'P5', 'M7'], suffix: 'm(maj7)', rank: 0 },
  { quality: 'aug7', intervals: ['P1', 'M3', 'A5', 'm7'], suffix: '+7', rank: 0 },
  { quality: 'augMaj7', intervals: ['P1', 'M3', 'A5', 'M7'], suffix: '+maj7', rank: 0 },
  { quality: 'sus2', intervals: ['P1', 'M2', 'P5'], suffix: 'sus2', rank: 1 },
  { quality: 'sus4', intervals: ['P1', 'P4', 'P5'], suffix: 'sus4', rank: 1 },
  { quality: 'dom7sus4', intervals: ['P1', 'P4', 'P5', 'm7'], suffix: '7sus4', rank: 1 },
  // Added-sixth chords (lead-sheet "C6", "Cm6"): same notes as a seventh chord on the 6th.
  { quality: 'maj6', intervals: ['P1', 'M3', 'P5', 'M6'], suffix: '6', rank: 1 },
  { quality: 'min6', intervals: ['P1', 'm3', 'P5', 'M6'], suffix: 'm6', rank: 1 },
  { quality: 'dom7b5', intervals: ['P1', 'M3', 'd5', 'm7'], suffix: '7(♭5)', rank: 1 },
  // Augmented sixths from ♭6̂ (A♭ in C): It = ♭6̂ 1̂ ♯4̂, Fr adds 2̂, Ger adds ♭3̂, EnGer spells it ♯2̂ (§21.2).
  // Their symbols are the book's lead-sheet forms (§21.4): A♭7(no5), A♭7(♭5), A♭7.
  { quality: 'it6', intervals: ['P1', 'M3', 'A6'], suffix: '7(no5)', rank: 2, keyed: true },
  { quality: 'fr6', intervals: ['P1', 'M3', 'A4', 'A6'], suffix: '7(♭5)', rank: 2, keyed: true },
  { quality: 'ger6', intervals: ['P1', 'M3', 'P5', 'A6'], suffix: '7', rank: 2, keyed: true },
  { quality: 'enGer6', intervals: ['P1', 'M3', 'AA4', 'A6'], suffix: '7', rank: 2, keyed: true },
];

/** The augmented sixth chords, in the book's order (§21.2). */
export const AUGMENTED_SIXTHS = [
  'it6',
  'fr6',
  'ger6',
  'enGer6',
] as const satisfies readonly ChordQuality[];

export function isAugmentedSixth(quality: ChordQuality): boolean {
  return (AUGMENTED_SIXTHS as readonly ChordQuality[]).includes(quality);
}

const TEMPLATE_BY_QUALITY = new Map(TEMPLATES.map((t) => [t.quality, t]));

function template(quality: ChordQuality): ChordTemplate {
  return TEMPLATE_BY_QUALITY.get(quality) as ChordTemplate;
}

export function chordIntervals(quality: ChordQuality): SpelledInterval[] {
  return template(quality).intervals.map(parseInterval);
}

export function isSixthChord(quality: ChordQuality): boolean {
  return quality === 'maj6' || quality === 'min6';
}

export function isSeventhChord(quality: ChordQuality): boolean {
  return (
    template(quality).intervals.length === 4 && !isSixthChord(quality) && !isAugmentedSixth(quality)
  );
}

export function isSusChord(quality: ChordQuality): boolean {
  return quality === 'sus2' || quality === 'sus4' || quality === 'dom7sus4';
}

/** Chord members by position: root, 3rd, 5th, 7th (for sus chords the "3rd" slot holds the 2nd/4th). */
export const MEMBER_NAMES = ['root', '3rd', '5th', '7th'] as const;

export interface ChordId {
  root: PitchName;
  quality: ChordQuality;
  /** 0 = root position, 1 = 3rd in the bass (1st inversion), 2 = 5th, 3 = 7th. */
  inversion: number;
  bass: PitchName;
  /** Chord tones in stacked-thirds order from the root (spelled). */
  tones: PitchName[];
  /** Lead-sheet symbol, e.g. "E♭/G", "A♯°/C♯", "D♯ø7". */
  symbol: string;
  /** Figured-bass inversion symbol: "" (root-position triad), "6", "6/4", "7", "6/5", "4/3", "4/2". */
  figuredBass: string;
  /** Members not played (a 7th chord without its 5th is still named), e.g. ["5th"]. */
  missing: string[];
  /** The played notes, spelled to match this reading, lowest first. Empty when built from a symbol. */
  pitches: Pitch[];
  /** Roman numeral in the given key, when one applies (filled in by roman.ts). */
  roman?: string;
}

/** Spelled chord tones from a root: ("D", "maj") → D F♯ A. */
export function chordTones(root: PitchName, quality: ChordQuality): PitchName[] {
  const start: Pitch = { ...root, octave: 4 };
  return chordIntervals(quality).map((i) => {
    const p = transpose(start, i, 'up');
    return { letter: p.letter, accidental: p.accidental };
  });
}

/** Sus and sixth chords are lead-sheet chords: no figured bass or Roman numeral in the book's system. */
export function isLeadSheetOnly(quality: ChordQuality): boolean {
  return isSusChord(quality) || isSixthChord(quality) || quality === 'dom7b5';
}

export function figuredBassFor(quality: ChordQuality, inversion: number): string {
  if (isLeadSheetOnly(quality) || isAugmentedSixth(quality)) return '';
  if (isSeventhChord(quality)) return ['7', '6/5', '4/3', '4/2'][inversion] ?? '';
  return ['', '6', '6/4'][inversion] ?? '';
}

export function chordSymbol(root: PitchName, quality: ChordQuality, bass?: PitchName): string {
  const base = formatPitchName(root) + template(quality).suffix;
  return bass && !samePitchName(bass, root) ? `${base}/${formatPitchName(bass)}` : base;
}

/** Build a ChordId from a root, quality and inversion (no played notes). */
export function makeChord(root: PitchName, quality: ChordQuality, inversion = 0): ChordId {
  const tones = chordTones(root, quality);
  const bass = tones[inversion];
  if (!bass) throw new RangeError(`Inversion ${String(inversion)} doesn't exist for ${quality}`);
  return {
    root: { letter: root.letter, accidental: root.accidental },
    quality,
    inversion,
    bass,
    tones,
    symbol: chordSymbol(root, quality, bass),
    figuredBass: figuredBassFor(quality, inversion),
    missing: [],
    pitches: [],
  };
}

// ── Chord symbols ─────────────────────────────────────────────────────────────────────────────────

/** Suffix spellings accepted when parsing (the book uses both Δ7 and maj7, ch. 8.4). */
const SUFFIX_ALIASES: Record<string, ChordQuality> = {
  '': 'maj',
  M: 'maj',
  maj: 'maj',
  m: 'min',
  min: 'min',
  '-': 'min',
  '°': 'dim',
  o: 'dim',
  dim: 'dim',
  '+': 'aug',
  aug: 'aug',
  '7': 'dom7',
  maj7: 'maj7',
  M7: 'maj7',
  Δ7: 'maj7',
  Δ: 'maj7',
  m7: 'min7',
  min7: 'min7',
  '-7': 'min7',
  ø7: 'hdim7',
  ø: 'hdim7',
  m7b5: 'hdim7',
  'm7♭5': 'hdim7',
  '°7': 'dim7',
  o7: 'dim7',
  dim7: 'dim7',
  'm(maj7)': 'minMaj7',
  mM7: 'minMaj7',
  '+7': 'aug7',
  aug7: 'aug7',
  '+maj7': 'augMaj7',
  '+M7': 'augMaj7',
  sus2: 'sus2',
  sus4: 'sus4',
  sus: 'sus4',
  '7sus4': 'dom7sus4',
  '7sus': 'dom7sus4',
  '6': 'maj6',
  m6: 'min6',
  min6: 'min6',
  '7(♭5)': 'dom7b5',
  '7(b5)': 'dom7b5',
  '7♭5': 'dom7b5',
  '7b5': 'dom7b5',
};

/**
 * Parse a lead-sheet symbol: "E♭", "F♯m", "A♯°/C♯", "GΔ7", "Bm7/D", "Esus2". The bass after a slash
 * must be a chord tone (slash chords with other bass notes arrive with the jazz chapter).
 */
export function parseChordSymbol(text: string): ChordId {
  const match = /^([A-Ga-g](?:𝄪|𝄫|##|bb|♯|♭|#|b|x)?)(.*?)(?:\/(.+))?$/u.exec(text.trim());
  if (!match) throw new Error(`Not a chord symbol: "${text}"`);
  const root = parsePitchName(match[1] as string);
  const quality = SUFFIX_ALIASES[match[2] as string];
  if (!quality) throw new Error(`Unknown chord quality in "${text}"`);
  const tones = chordTones(root, quality);
  let inversion = 0;
  if (match[3] !== undefined) {
    const bass = parsePitchName(match[3]);
    inversion = tones.findIndex((t) => samePitchName(t, bass));
    if (inversion < 0) throw new Error(`Bass ${match[3]} is not a tone of ${text}`);
  }
  return makeChord(root, quality, inversion);
}

/**
 * Close-position voicing, bass first: each tone stacked above the previous within an octave.
 * voiceChord(parseChordSymbol("G/D"), 3) → D3 G3 B3.
 */
export function voiceChord(chord: ChordId, bassOctave = 4): Pitch[] {
  const order = [...chord.tones.slice(chord.inversion), ...chord.tones.slice(0, chord.inversion)];
  const out: Pitch[] = [];
  for (const tone of order) {
    const previous = out[out.length - 1];
    let p: Pitch = { ...tone, octave: previous ? previous.octave : bassOctave };
    while (previous && pitchToMidi(p) <= pitchToMidi(previous)) p = { ...p, octave: p.octave + 1 };
    out.push(p);
  }
  return out;
}

// ── Identification ────────────────────────────────────────────────────────────────────────────────

interface Candidate {
  chord: ChordId;
  /** Spelled input whose spelling this reading keeps exactly (always true for MIDI input). */
  spellingMatches: boolean;
  keyFit: number;
  accidentals: number;
}

/** Spellings of a pitch class to try as a root, simplest first. */
function rootSpellings(pc: number): PitchName[] {
  return midiToPitchCandidates(60 + pc).map(({ letter, accidental }) => ({ letter, accidental }));
}

/**
 * All readings of a set of notes as a chord, best first (PLAN §4 `identifyChord`).
 *
 * - `notes`: MIDI numbers (from a keyboard) or spelled pitches (from the staff). Order doesn't matter;
 *   the lowest note is the bass. Needs at least three different pitch classes.
 * - `key`: guides spelling and ranking; without one, C major's conventions are used (PLAN §5).
 *
 * Ranking: exact spelling match (staff input) → complete chords before ones missing a 5th → triads and
 * sevenths before sus chords → most tones in the key → root in the bass → fewest accidentals.
 *
 * `everyRoot`: also the roots of a symmetric chord (°7, +, 7(♭5)) that fit the key less well than the best one.
 */
export function identifyChord(
  notes: readonly number[] | readonly Pitch[],
  key?: KeyContext,
  { everyRoot = false }: { everyRoot?: boolean } = {},
): ChordId[] {
  if (notes.length === 0) return [];
  const spelled = typeof notes[0] === 'object' ? (notes as readonly Pitch[]) : null;
  const midis = spelled ? spelled.map(pitchToMidi) : [...(notes as readonly number[])];
  const order = midis.map((m, index) => ({ m, index })).sort((a, b) => a.m - b.m);
  const bassMidi = (order[0] as { m: number }).m;
  const pcs = [...new Set(midis.map((m) => mod(m, 12)))];
  if (pcs.length < 3) return [];
  const context = key ?? C_MAJOR;

  const candidates: Candidate[] = [];
  for (const rootPc of pcs) {
    for (const t of TEMPLATES) {
      if (t.keyed) continue;
      const offsets = t.intervals.map((i) => mod(intervalSemitones(parseInterval(i)), 12));
      const relative = new Set(pcs.map((pc) => mod(pc - rootPc, 12)));
      // Only a *perfect* 5th can be left out: in +7, ø7 or °7 the altered 5th is what defines the chord.
      const missing = matchTemplate(offsets, relative, t.rank === 0 && t.intervals[2] === 'P5');
      if (missing === null) continue;
      for (const root of rootSpellings(rootPc)) {
        const candidate = buildCandidate(root, t, missing, midis, bassMidi, spelled, context);
        if (candidate) candidates.push(candidate);
      }
    }
  }

  if (key && spelled)
    candidates.push(...augmentedSixthCandidates(key, pcs, midis, bassMidi, spelled));
  candidates.sort(compareCandidates);
  const seen = new Set<string>();
  const out: ChordId[] = [];
  for (const c of usefulReadings(candidates, spelled !== null, everyRoot)) {
    // Keep the best-spelled version of each (root pitch class, quality) reading.
    const id = `${String(pitchClass(c.chord.root))}:${c.chord.quality}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(c.chord);
  }
  return out;
}

/** ♭6̂ of a key: the lowered 6̂ in major, 6̂ itself in minor (book §21.1). */
export function loweredSixth(key: KeyContext): PitchName {
  const sixth = degreeNote(key, 6);
  return key.mode === 'major' ? { ...sixth, accidental: sixth.accidental - 1 } : sixth;
}

/**
 * Written notes spelled as one of the key's augmented sixth chords (A♭–C–F♯ in C): that reading, which
 * keeps their spelling. The enharmonic German sixth belongs to major keys only (§21.2).
 */
function augmentedSixthCandidates(
  key: KeyContext,
  pcs: readonly number[],
  midis: readonly number[],
  bassMidi: number,
  spelled: readonly Pitch[],
): Candidate[] {
  const root = loweredSixth(key);
  return TEMPLATES.filter((t) => t.keyed && (t.quality !== 'enGer6' || key.mode === 'major'))
    .filter((t) => {
      const tonePcs = new Set(chordTones(root, t.quality).map(pitchClass));
      return tonePcs.size === pcs.length && pcs.every((pc) => tonePcs.has(pc));
    })
    .map((t) => buildCandidate(root, t, [], midis, bassMidi, spelled, key))
    .filter((c): c is Candidate => c !== null && c.spellingMatches);
}

/** Chords whose notes divide the octave evenly, so any of them can be the root (book ch. 6, 8). */
const SYMMETRIC: ReadonlySet<ChordQuality> = new Set<ChordQuality>(['aug', 'dim7', 'dom7b5']);

/**
 * Drop readings that are technically possible but not useful (sorted candidates in, same order out):
 * - If the notes form a complete chord, no reading that needs an omitted 5th (B–D–F is B°, not
 *   "D°7 without its 5th", which would also respell B as C♭).
 * - A symmetric chord (°7, +) can be named from any of its notes. Keep only the roots whose spelling
 *   fits the key as well as the best one: in C major B–D–F–A♭ gives B°7 and G♯°7/B (vii°7 of vi), not
 *   D°7/C♭ or E♯°7/B. Written notes always keep the reading that matches their spelling (E–G♯–B♯ is E+
 *   even in C major).
 */
function usefulReadings(
  sorted: readonly Candidate[],
  written: boolean,
  everyRoot: boolean,
): Candidate[] {
  const complete = sorted.some((c) => c.chord.missing.length === 0);
  const bestFit = new Map<ChordQuality, number>();
  for (const c of sorted) {
    if (SYMMETRIC.has(c.chord.quality)) {
      bestFit.set(c.chord.quality, Math.max(bestFit.get(c.chord.quality) ?? 0, c.keyFit));
    }
  }
  return sorted.filter(
    (c) =>
      !(complete && c.chord.missing.length > 0) &&
      !(
        !everyRoot &&
        SYMMETRIC.has(c.chord.quality) &&
        !(written && c.spellingMatches) &&
        c.keyFit < (bestFit.get(c.chord.quality) ?? 0)
      ),
  );
}

/**
 * Does the played set of pitch classes (relative to a root) match the template? Returns the missing
 * members, or null for no match. Only a seventh chord's perfect 5th may be left out, as in common keyboard
 * and four-part voicings; not for sus chords, where a missing 5th leaves too little to name.
 */
function matchTemplate(
  offsets: readonly number[],
  relative: ReadonlySet<number>,
  allowMissingFifth: boolean,
): string[] | null {
  const templateSet = new Set(offsets);
  for (const pc of relative) if (!templateSet.has(pc)) return null;
  const missing = offsets.flatMap((o, index) =>
    relative.has(o) ? [] : [MEMBER_NAMES[index] as string],
  );
  if (missing.length === 0) return missing;
  if (allowMissingFifth && offsets.length === 4 && missing.length === 1 && missing[0] === '5th')
    return missing;
  return null;
}

function buildCandidate(
  root: PitchName,
  t: ChordTemplate,
  missing: string[],
  midis: readonly number[],
  bassMidi: number,
  spelled: readonly Pitch[] | null,
  key: KeyContext,
): Candidate | null {
  const tones = chordTones(root, t.quality);
  if (tones.some((tone) => Math.abs(tone.accidental) > MAX_ACCIDENTAL)) return null;
  const toneForPc = (pc: number) => tones.find((tone) => pitchClass(tone) === pc) as PitchName;
  const pitches = midis.map((m) => {
    const tone = toneForPc(mod(m, 12));
    return spellMidiWithLetter(m, tone.letter) as Pitch;
  });
  const bass = toneForPc(mod(bassMidi, 12));
  const inversion = tones.findIndex((tone) => samePitchName(tone, bass));
  const spellingMatches = spelled
    ? spelled.every((p, index) => samePitchName(p, pitches[index] as Pitch))
    : true;
  const present = tones.filter((_, index) => !missing.includes(MEMBER_NAMES[index] as string));
  const chord: ChordId = {
    root,
    quality: t.quality,
    inversion,
    bass,
    tones,
    symbol: chordSymbol(root, t.quality, bass),
    figuredBass: figuredBassFor(t.quality, inversion),
    missing,
    pitches: [...pitches].sort((a, b) => pitchToMidi(a) - pitchToMidi(b)),
  };
  return {
    chord,
    spellingMatches,
    keyFit: present.filter((tone) => isInKey(tone, key)).length,
    accidentals: present.reduce((sum, tone) => sum + Math.abs(tone.accidental), 0),
  };
}

function compareCandidates(a: Candidate, b: Candidate): number {
  return (
    Number(b.spellingMatches) - Number(a.spellingMatches) ||
    a.chord.missing.length - b.chord.missing.length ||
    template(a.chord.quality).rank - template(b.chord.quality).rank ||
    b.keyFit - a.keyFit ||
    Number(a.chord.inversion !== 0) - Number(b.chord.inversion !== 0) ||
    a.accidentals - b.accidentals
  );
}

// ── Words ─────────────────────────────────────────────────────────────────────────────────────────

const QUALITY_NAMES: Record<ChordQuality, string> = {
  maj: 'major triad',
  min: 'minor triad',
  dim: 'diminished triad',
  aug: 'augmented triad',
  sus2: 'suspended 2nd (sus2)',
  sus4: 'suspended 4th (sus4)',
  dom7: 'dominant seventh (major-minor)',
  maj7: 'major seventh',
  min7: 'minor seventh',
  hdim7: 'half-diminished seventh',
  dim7: 'fully diminished seventh',
  minMaj7: 'minor-major seventh',
  aug7: 'augmented seventh',
  augMaj7: 'augmented major seventh',
  dom7sus4: 'dominant seventh sus4',
  maj6: 'major sixth (added sixth)',
  min6: 'minor sixth (added sixth)',
  dom7b5: 'dominant seventh with a flat 5th',
  it6: 'Italian augmented sixth',
  fr6: 'French augmented sixth',
  ger6: 'German augmented sixth',
  enGer6: 'enharmonic German augmented sixth',
};

export function chordQualityName(quality: ChordQuality): string {
  return QUALITY_NAMES[quality];
}

/** "root position", "first inversion (3rd in the bass)" … (book ch. 6.3, 8.2). */
export function inversionName(chord: Pick<ChordId, 'quality' | 'inversion'>): string {
  // An augmented sixth isn't a stack of thirds: its usual position has ♭6̂ in the bass (book §21.1).
  if (isAugmentedSixth(chord.quality)) {
    return chord.inversion === 0 ? '♭6̂ in the bass' : 'another note than ♭6̂ in the bass';
  }
  if (chord.inversion === 0) return 'root position';
  const ordinals = ['', 'first', 'second', 'third'];
  let member: string | undefined = MEMBER_NAMES[chord.inversion];
  if (isSusChord(chord.quality) && chord.inversion === 1)
    member = chord.quality === 'sus2' ? '2nd' : '4th';
  if (isSixthChord(chord.quality) && chord.inversion === 3) member = '6th';
  return `${ordinals[chord.inversion] ?? ''} inversion (${member ?? ''} in the bass)`;
}
