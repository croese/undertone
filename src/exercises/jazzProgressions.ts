/**
 * Jazz progressions (book §31.7–31.8; M9a, M9b): ii–V–I, turnarounds, the same with tritone substitutes, and a
 * 12-bar jazz blues, in any key. Shared by the voicing and progression drills and the `JazzVoicings` widget.
 */
import { type JazzChord, makeJazzChord } from '../engine/jazz';
import { degreeNote, type KeyContext } from '../engine/key';
import { midiToPitchCandidates, type PitchName, pitchClass } from '../engine/pitch';

interface ProgressionChord {
  degree: number;
  suffix: string;
  /** A root a half step lower than the key's: ♭II, ♭III. */
  flat?: true;
  /** With extensions, when it isn't the usual `RICH` one. */
  rich?: string;
  /** Length in bars; 1 if not given. */
  bars?: number;
}

export interface JazzProgressionInfo {
  name: string;
  mode: KeyContext['mode'];
  chords: readonly ProgressionChord[];
  /** Chords that stand in for a dominant a tritone away: indices. */
  substitutes?: readonly number[];
  /** Chords on each line of music, for a long progression. */
  rows?: readonly number[];
}

const c = (
  degree: number,
  suffix: string,
  more: Omit<ProgressionChord, 'degree' | 'suffix'> = {},
): ProgressionChord => ({ degree, suffix, ...more });
const ALTERED = '7(♯9,♯5)';

export const JAZZ_PROGRESSIONS = {
  'ii-V-I': { name: 'ii–V–I', mode: 'major', chords: [c(2, 'm7'), c(5, '7'), c(1, 'Δ7')] },
  'ii-V-i': {
    name: 'minor ii–V–i',
    mode: 'minor',
    chords: [c(2, 'm7(♭5)'), c(5, '7', { rich: ALTERED }), c(1, 'm6')],
  },
  'I-vi-ii-V': {
    name: 'I–vi–ii–V',
    mode: 'major',
    chords: [c(1, 'Δ7'), c(6, 'm7'), c(2, 'm7'), c(5, '7')],
  },
  'iii-vi-ii-V-I': {
    name: 'iii–vi–ii–V–I',
    mode: 'major',
    chords: [c(3, 'm7'), c(6, 'm7'), c(2, 'm7'), c(5, '7'), c(1, 'Δ7')],
  },
  dominants: {
    name: 'III7–VI7–II7–V7',
    mode: 'major',
    chords: [c(3, '7'), c(6, '7'), c(2, '7'), c(5, '7')],
  },
  'ii-subV-I': {
    name: 'ii–♭II7–I',
    mode: 'major',
    chords: [c(2, 'm7'), c(2, '7', { flat: true }), c(1, 'Δ7')],
    substitutes: [1],
  },
  'dominants-sub': {
    name: 'III7–♭III7–II7–♭II7',
    mode: 'major',
    chords: [c(3, '7'), c(3, '7', { flat: true }), c(2, '7'), c(2, '7', { flat: true })],
    substitutes: [1, 3],
  },
  blues: {
    name: 'jazz blues, 12 bars',
    mode: 'major',
    chords: [
      c(1, '6'),
      c(4, '7'),
      c(1, '7'),
      c(1, '7', { rich: ALTERED }),
      c(4, '7'),
      c(4, '7'),
      c(1, '7'),
      c(6, '7', { rich: ALTERED }),
      c(2, 'm7'),
      c(5, '7', { rich: ALTERED }),
      c(1, '7', { bars: 0.5 }),
      c(3, '7', { flat: true, bars: 0.5 }),
      c(2, '7', { bars: 0.5 }),
      c(2, '7', { flat: true, bars: 0.5 }),
    ],
    substitutes: [11, 13],
    rows: [4, 4, 6],
  },
} as const satisfies Record<string, JazzProgressionInfo>;

export type JazzProgression = keyof typeof JAZZ_PROGRESSIONS;
export const PROGRESSION_IDS = Object.keys(JAZZ_PROGRESSIONS) as [
  JazzProgression,
  ...JazzProgression[],
];
export const progressionInfo = (id: JazzProgression): JazzProgressionInfo => JAZZ_PROGRESSIONS[id];

/** Each chord type with the 9th, 13th or alterations it usually carries: five notes to voice. */
const RICH: Record<string, string> = {
  m7: 'm9',
  '7': '9(13)',
  Δ7: 'Δ9',
  'm7(♭5)': 'm9(♭5)',
  '6': '6/9',
  m6: 'm6/9',
};

/** A root as a lead sheet writes it: B7, not C♭7, and no double accidentals. */
export function leadSheetRoot(p: PitchName): PitchName {
  const pc = pitchClass(p);
  const [plain] = midiToPitchCandidates(60 + pc);
  const white = plain?.accidental === 0;
  return plain && white ? { letter: plain.letter, accidental: 0 } : p;
}

const lowered = (p: PitchName): PitchName =>
  leadSheetRoot({ letter: p.letter, accidental: p.accidental - 1 });

/** The progression's chords in a key; `rich`, with extensions and altered dominants, for five-note voicings. */
export function progressionChords(id: JazzProgression, k: KeyContext, rich = false): JazzChord[] {
  return progressionInfo(id).chords.map((ch) => {
    const root = degreeNote(k, ch.degree);
    const suffix = rich ? (ch.rich ?? RICH[ch.suffix] ?? ch.suffix) : ch.suffix;
    return makeJazzChord(ch.flat ? lowered(root) : root, suffix);
  });
}

/** The dominant 7th a tritone away, which shares a dominant's 3rd and 7th (§31.8). */
export function tritoneSubstitute(root: PitchName): PitchName {
  const [plain] = midiToPitchCandidates(60 + ((pitchClass(root) + 6) % 12));
  // Flats rather than sharps, as lead sheets name them: D♭7 for G7, G♭7 for C7.
  const flat = midiToPitchCandidates(60 + ((pitchClass(root) + 6) % 12)).find(
    (p) => p.accidental === -1,
  );
  const p = plain?.accidental === 0 ? plain : (flat ?? plain);
  if (!p) throw new Error('no note there');
  return { letter: p.letter, accidental: p.accidental };
}
