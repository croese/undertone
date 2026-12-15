/**
 * Shared pieces for the chord, Roman numeral, scale-degree and cadence generators (M3): choosing a key,
 * the cadence that sets it up by ear, Roman numeral labels, placing a chord on a staff, and checking a
 * chord that was written or played, with the specific feedback PLAN §10 asks for.
 */
import {
  type ChordId,
  chordQualityName,
  identifyChord,
  inversionName,
  isSeventhChord,
  isSusChord,
  voiceChord,
} from '../../engine/chord';
import { intervalBetween, intervalLongName } from '../../engine/interval';
import {
  type KeyContext,
  keyFromSignature,
  keyLabel,
  type Mode as KeyMode,
  sameKey,
} from '../../engine/key';
import { changesKey, type ProgressionChord } from '../../engine/progression';
import { type Clef, staffPosition } from '../../engine/notation';
import {
  formatPitch,
  formatPitchName,
  mod,
  type Pitch,
  type PitchName,
  pitchClass,
  pitchToMidi,
  samePitchName,
} from '../../engine/pitch';
import { diatonicChord, type RomanAnalysis } from '../../engine/roman';
import { voiceProgression } from '../../engine/voicing';
import { pick, randomInt, type Rng } from '../framework/rng';
import type { CheckResult, Confusion, Notation, PlaySteps } from '../framework/types';
import { capitalise, spellLike } from './shared';

/** A random key: mode from `modes`, signature up to `maxAccidentals` sharps or flats. */
export function randomKey(rng: Rng, modes: readonly KeyMode[], maxAccidentals: number): KeyContext {
  const count = randomInt(rng, 2 * maxAccidentals + 1) - maxAccidentals;
  return keyFromSignature(count, pick(rng, modes));
}

/** I–IV–V–I (i–iv–V–i in minor) as four-voice chords: plays before a question to set up the key. */
export function keyCadence(k: KeyContext): PlaySteps {
  const chords = [1, 4, 5, 1].map((d) => diatonicChord(k, d));
  return voiceProgression(chords, k.tonic).map((c) => c.map(pitchToMidi));
}

/** The tonic octave so the scale from it sits around middle C (G3–F♯4 for the tonic). */
export function tonicOctave(k: KeyContext): number {
  return pitchToMidi({ ...k.tonic, octave: 4 }) > 66 ? 3 : 4;
}

/** One chord in the middle of a four-voice texture (bass low, three close upper voices). */
export function voiceOne(chord: ChordId): Pitch[] {
  return voiceProgression([chord])[0] ?? [];
}

const SUPER: Record<string, string> = {
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
};
const SUB: Record<string, string> = { '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇' };

/** "V⁶₅", "ii°⁶", "IM⁷": the figures stacked as the Live Namer shows them, in plain text for buttons. */
export function romanLabel(a: RomanAnalysis): string {
  // The book writes augmented sixths with the + and 6 raised: It⁺⁶, Ger⁺⁶ (§21.2).
  if (a.chromatic === 'augmentedSixth') return `${a.numeral}⁺⁶`;
  const [top, bottom] = a.figures;
  return (
    a.numeral +
    a.qualityMark +
    (top ? (SUPER[top] ?? top) : '') +
    (bottom ? (SUB[bottom] ?? bottom) : '') +
    (a.applied ? `/${a.applied}` : '')
  );
}

/**
 * Each chord's label under the staff. A progression that changes key labels the first chord and each new
 * key ("C: I", "G: V⁷"); a pivot stacks its two readings ("vi" over "G: ii", book §22.4).
 */
export function chordLabels(
  chords: readonly Pick<ProgressionChord, 'analysis' | 'key' | 'pivot'>[],
): string[] {
  if (!changesKey(chords)) return chords.map((c) => romanLabel(c.analysis));
  return chords.map((c, i) => {
    const prev = chords[i - 1];
    const own = romanLabel(c.analysis);
    if (prev && sameKey(prev.key, c.key)) return own;
    const label = `${keyLabel(c.key)} ${own}`;
    return c.pivot && prev ? `${romanLabel(c.pivot.analysis)}\n${label}` : label;
  });
}

/** For screen readers: "V six five", "ii diminished six". */
export function romanSpoken(a: RomanAnalysis): string {
  const marks: Record<string, string> = {
    '°': ' diminished',
    ø: ' half-diminished',
    '+': ' augmented',
    M: ' major',
    '+M': ' augmented major',
  };
  const figures = a.figures.length > 0 ? ` ${a.figures.join(' ')}` : '';
  if (a.chromatic === 'augmentedSixth') {
    const names: Record<string, string> = {
      It: 'Italian',
      Fr: 'French',
      Ger: 'German',
      EnGer: 'enharmonic German',
    };
    return `${names[a.numeral] ?? a.numeral} augmented sixth`;
  }
  if (a.chromatic === 'neapolitan') return `Neapolitan${figures}`;
  const of = a.applied ? ` of ${a.applied}` : '';
  return `${a.numeral}${marks[a.qualityMark] ?? ''}${figures}${of}`;
}

/** Short quality names for answer buttons (the engine's long names say "triad" or "(major-minor)"). */
export const QUALITY_LABELS: Record<string, string> = {
  maj: 'major',
  min: 'minor',
  dim: 'diminished',
  aug: 'augmented',
  sus2: 'sus2',
  sus4: 'sus4',
  dom7: 'dominant 7th',
  maj7: 'major 7th',
  min7: 'minor 7th',
  hdim7: 'half-diminished 7th',
  dim7: 'diminished 7th',
};

/** "D–F–A: minor 3rd + major 3rd" (and "minor 7th above the root" for sevenths). Book ch. 6.1, 8.1. */
export function explainQuality(chord: ChordId): string {
  if (isSusChord(chord.quality)) {
    // Not a stack of 3rds: the 3rd is replaced by a 2nd or 4th (book ch. 6.5).
    const [root, middle, fifth] = chord.tones.map((t): Pitch => ({ ...t, octave: 4 }));
    if (root && middle && fifth) {
      const up = (p: Pitch) => (pitchToMidi(p) <= pitchToMidi(root) ? { ...p, octave: 5 } : p);
      const names = chord.tones.map(formatPitchName).join('–');
      return `${names} is a ${chordQualityName(chord.quality)} chord: a ${intervalLongName(intervalBetween(root, up(middle)))} and a ${intervalLongName(intervalBetween(root, up(fifth)))} above the root, and no 3rd.`;
    }
  }
  const stack = chord.tones.map((t): Pitch => ({ ...t, octave: 4 }));
  // Stack upwards so each interval is a 3rd.
  for (let i = 1; i < stack.length; i++) {
    const below = stack[i - 1] as Pitch;
    let p = stack[i] as Pitch;
    while (pitchToMidi(p) <= pitchToMidi(below)) p = { ...p, octave: p.octave + 1 };
    stack[i] = p;
  }
  const thirds = stack
    .slice(1)
    .map((p, i) => intervalLongName(intervalBetween(stack[i] as Pitch, p)))
    .join(' + ');
  const names = chord.tones.map(formatPitchName).join('–');
  const seventh =
    isSeventhChord(chord.quality) && stack[3]
      ? `, with a ${intervalLongName(intervalBetween(stack[0] as Pitch, stack[3]))} from root to 7th`
      : '';
  return `${names} is a ${chordQualityName(chord.quality)}: ${thirds}${seventh}.`;
}

/** Where the chord sits best on a clef: the bass octave that puts its notes nearest the middle line. */
export function placeChord(chord: ChordId, clef: Clef): Pitch[] {
  let best: Pitch[] = [];
  let bestScore = Infinity;
  for (let octave = 1; octave <= 6; octave++) {
    const voiced = voiceChord(chord, octave);
    const positions = voiced.map((p) => staffPosition(p, clef));
    const score = Math.abs(Math.min(...positions) + Math.max(...positions));
    const fits = positions.every((pos) => Math.abs(pos) <= 7);
    if (fits && score < bestScore) {
      best = voiced;
      bestScore = score;
    }
  }
  return best;
}

/** "a D minor triad", "an E♭ dominant 7th", with the inversion in words when not root position. */
export function chordInWords(chord: ChordId): string {
  const root = formatPitchName(chord.root);
  const name = chordQualityName(chord.quality)
    .replace(' (major-minor)', '')
    .replace('seventh', '7th');
  const article = /^[AEF]/.test(root) ? 'an' : 'a';
  const inversion =
    chord.inversion === 0 ? '' : `, ${inversionName(chord).replace(/ \(.*\)$/, '')}`;
  return `${article} ${root} ${name}${inversion}`;
}

function notationOf(clef: Clef | 'grand', key: KeyContext | undefined, notes: Notation['columns']) {
  return { clef, ...(key ? { keySignature: key } : {}), columns: notes };
}

export interface ChordTarget {
  chord: ChordId;
  /** How the chord is shown in the answer staff and played. */
  voicing: Pitch[];
  clef: Clef;
  key?: KeyContext;
  /** Name used in messages, e.g. "V⁶₅ in D major" or "Dm/F". */
  name: string;
  /** Extra sentence after a mistake (e.g. how a Roman numeral turns into notes). */
  hint: string;
  context?: PlaySteps;
}

function chordResult(
  t: ChordTarget,
  correct: boolean,
  message: string,
  given?: Notation,
  confusion?: Confusion,
): CheckResult {
  return {
    correct,
    feedback: {
      message,
      answer: notationOf(t.clef, t.key, [
        { notes: t.voicing.map((pitch) => ({ pitch, mark: correct ? 'correct' : 'expected' })) },
      ]),
      ...(given ? { given } : {}),
      audio: [t.voicing.map(pitchToMidi)],
      ...(t.context ? { context: t.context } : {}),
    },
    ...(correct || !confusion ? {} : { confusion }),
  };
}

function list(names: readonly PitchName[]): string {
  return names.map(formatPitchName).join(' ');
}

/**
 * Check notes against a chord. `spelled` true: written on a staff, so spelling counts (book ch. 6:
 * "a 3rd above D is F♯, not G♭"). False: played, so only the sounds count and they're shown with the
 * chord's spelling (PLAN §5 strategy 1). Doubling and octave don't matter; the bass note does.
 */
export function checkChord(t: ChordTarget, notes: readonly Pitch[], spelled: boolean): CheckResult {
  const tones = t.chord.tones;
  const sorted = [...notes].sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
  const isTone = (p: PitchName) =>
    spelled
      ? tones.some((x) => samePitchName(x, p))
      : tones.some((x) => pitchClass(x) === pitchClass(p));
  const given = notationOf(t.clef, t.key, [
    { notes: sorted.map((pitch) => ({ pitch, mark: isTone(pitch) ? 'correct' : 'wrong' })) },
  ]);
  const verb = spelled ? 'Write' : 'Play';
  if (sorted.length === 0) {
    return chordResult(t, false, `${verb} the chord: ${list(tones)}. ${t.hint}`);
  }
  const givenName = identifyChord(sorted, t.key)[0]?.symbol ?? sorted.map(formatPitch).join(' ');
  const confusion = {
    topic: `chord:${t.chord.quality}`,
    expected: t.chord.symbol,
    given: givenName,
  };

  // Spelling: the right sound with the wrong letter (written answers only).
  if (spelled) {
    const respelled = sorted.find(
      (p) => !isTone(p) && tones.some((x) => mod(pitchClass(x) - pitchClass(p), 12) === 0),
    );
    if (respelled) {
      const want = tones.find((x) => pitchClass(x) === pitchClass(respelled)) as PitchName;
      return chordResult(
        t,
        false,
        `${formatPitchName(respelled)} sounds right, but this chord spells it ${formatPitchName(want)}: its notes are ${list(tones)}, every other letter from ${formatPitchName(t.chord.root)}. ${t.hint}`,
        given,
        confusion,
      );
    }
  }
  const wrong = sorted.filter((p) => !isTone(p));
  const missing = tones.filter((x) =>
    spelled
      ? !sorted.some((p) => samePitchName(p, x))
      : !sorted.some((p) => pitchClass(p) === pitchClass(x)),
  );
  if (wrong.length > 0 || missing.length > 0) {
    const parts = [
      wrong.length > 0
        ? `${wrong.map(formatPitch).join(', ')} ${wrong.length === 1 ? "isn't" : "aren't"} part of ${t.name}`
        : '',
      missing.length > 0 ? `it needs ${list(missing)}` : '',
    ].filter(Boolean);
    const lead =
      wrong.length > 0 ? parts.join('; ') : `${capitalise(t.name)} also needs ${list(missing)}`;
    return chordResult(
      t,
      false,
      `${lead}. Its notes are ${list(tones)}. ${t.hint}`,
      given,
      confusion,
    );
  }
  const bass = sorted[0] as Pitch;
  if (pitchClass(bass) !== pitchClass(t.chord.bass)) {
    const actual = t.chord.tones.findIndex((x) => pitchClass(x) === pitchClass(bass));
    const asPlayed = inversionName({ quality: t.chord.quality, inversion: Math.max(0, actual) });
    return chordResult(
      t,
      false,
      `All the right notes, but ${formatPitchName(bass)} is in the bass: that's ${asPlayed}. ${capitalise(t.name)} needs ${formatPitchName(t.chord.bass)} in the bass (${inversionName(t.chord)}).`,
      given,
      { topic: 'inversion', expected: inversionName(t.chord), given: asPlayed },
    );
  }
  return chordResult(
    t,
    true,
    `Yes: ${t.name} is ${list(tones)}, with ${formatPitchName(t.chord.bass)} in the bass.`,
    given,
  );
}

/** A played chord: each note spelled like the chord where it sounds the same. */
export function checkPlayedChord(t: ChordTarget, midis: readonly number[]): CheckResult {
  return checkChord(
    t,
    [...new Set(midis)].map((m) => spellLike(m, t.voicing)),
    false,
  );
}
