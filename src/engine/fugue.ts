/**
 * Invention expositions and fugal answers (book ch. 30.7–30.8, M7d).
 *
 * - `fugueAnswer`: the answer to a fugue subject. A real answer is the subject a 5th up. A tonal answer
 *   answers 5̂ in the subject's head with 1̂ (up a 4th instead of a 5th), so it starts by confirming the
 *   tonic before it moves to the dominant; after the head it is a real answer.
 * - `inventionExposition`: the book's four-bar plan for an invention (§30.7), I–I–V–V–I: the theme in the
 *   upper voice, the bass a bar later an octave lower, both again a 5th up, then the tonic. The voice without
 *   the theme holds the note the theme led to. The book's two adjustments can each be turned off, to hear why
 *   they're there.
 *
 * Melodies are `MelodyNote`s (`melody.ts`).
 */
import { parseInterval, transpose } from './interval';
import { degreeNote, degreeOfLetter, diatonicNotes, type KeyContext } from './key';
import { type Pitch, type PitchName, pitchToMidi, samePitch, samePitchName } from './pitch';
import { isStep, type MelodyNote, melodyTicks, shiftSteps } from './melody';
import { type Duration, WHOLE } from './rhythm';

const P4 = parseInterval('P4');
const P5 = parseInterval('P5');
const up = (p: Pitch, i = P5) => transpose(p, i, 'up');

/** Is this note the key's own 1̂ or 5̂ (not a chromatic one on the same letter)? */
function degreeIn(k: KeyContext, p: PitchName): number | null {
  const d = degreeOfLetter(k, p.letter);
  return samePitchName(degreeNote(k, d), p) ? d : null;
}

// ── Fugal answers ─────────────────────────────────────────────────────────────────────────────────

export interface FugueAnswer {
  notes: MelodyNote[];
  /** Tonal: some note of the head was answered a 4th up instead of a 5th. */
  tonal: boolean;
  /** Indices of the notes answered a 4th up (5̂ answered by 1̂). */
  changed: number[];
  /** The head's length: the index of the first note after it. */
  head: number;
}

/** The subject a perfect 5th up, interval for interval. */
export function realAnswer(subject: readonly MelodyNote[]): MelodyNote[] {
  return subject.map((n) => (n.pitch ? { ...n, pitch: up(n.pitch) } : { ...n }));
}

/**
 * The answer, real or tonal. The head is the opening on 1̂ and 5̂, with any step-neighbours that return
 * (C–B–C): it ends at the first other note. Each 5̂ in the head is answered by 1̂ (a 4th up), so the
 * answer's opening stays on the tonic and dominant notes; every other note goes a 5th up, into the dominant.
 */
export function fugueAnswer(subject: readonly MelodyNote[], k: KeyContext): FugueAnswer {
  const sounding = subject.map((n, i) => ({ p: n.pitch, i })).filter((x) => x.p !== null) as {
    p: Pitch;
    i: number;
  }[];
  let head = subject.length;
  let prev: Pitch | null = null;
  for (const [j, { p, i }] of sounding.entries()) {
    const d = degreeIn(k, p);
    const next = sounding[j + 1]?.p;
    const neighbour =
      prev !== null && next !== undefined && isStep(prev, p) && samePitch(next, prev);
    if (d !== 1 && d !== 5 && !neighbour) {
      head = i;
      break;
    }
    prev = p;
  }
  const changed: number[] = [];
  const notes = subject.map((n, i) => {
    if (!n.pitch) return { ...n };
    if (i < head && degreeIn(k, n.pitch) === 5) {
      changed.push(i);
      return { ...n, pitch: up(n.pitch, P4) };
    }
    return { ...n, pitch: up(n.pitch) };
  });
  return { notes, tonal: changed.length > 0, changed, head };
}

// ── Invention expositions ─────────────────────────────────────────────────────────────────────────

export const EXPOSITION_HARMONY = ['I', 'I', 'V', 'V', 'I'] as const;

export interface InventionTheme {
  /** One bar of 4/4. */
  notes: MelodyNote[];
  /** The note the theme leads to on the next downbeat. */
  landing: Pitch;
}

/** Which of the book's adjustments to make (both on: the exposition as it should be). */
export interface ExpositionOptions {
  /** The bass lands on 5̂ under V (bar 3) and on 1̂ at the end (bar 5). */
  landing: boolean;
  /** In minor, the statements a 5th up use ↑6̂ and ↑7̂, the notes of V. */
  raised: boolean;
}

export type ExpositionVoice = 'upper' | 'lower';

export interface ExpositionStatement {
  /** 0-based bar. */
  bar: number;
  voice: ExpositionVoice;
  level: 'tonic' | 'dominant';
}

export interface ExpositionAdjustment {
  bar: number;
  voice: ExpositionVoice;
  reason: 'landing' | 'raised';
  /** Indices of the changed notes in the voice. */
  notes: number[];
  from: Pitch[];
  to: Pitch[];
}

export interface InventionExposition {
  upper: MelodyNote[];
  lower: MelodyNote[];
  statements: ExpositionStatement[];
  adjustments: ExpositionAdjustment[];
  /** Roman numerals for each bar (lower case in minor). */
  harmony: string[];
}

const WHOLE_NOTE: Duration = { value: 'w', dots: 0 };

/** The key's `degree` nearest to `midi` (ties go up). */
function nearestDegree(k: KeyContext, degree: number, midi: number): Pitch {
  const name = degreeNote(k, degree);
  let best: Pitch | null = null;
  for (let octave = 0; octave <= 8; octave++) {
    const p = { ...name, octave };
    const d = Math.abs(pitchToMidi(p) - midi);
    if (
      !best ||
      d < Math.abs(pitchToMidi(best) - midi) ||
      (d === Math.abs(pitchToMidi(best) - midi) && pitchToMidi(p) > pitchToMidi(best))
    )
      best = p;
  }
  return best as Pitch;
}

export function inventionExposition(
  theme: InventionTheme,
  k: KeyContext,
  options: ExpositionOptions,
): InventionExposition {
  if (melodyTicks(theme.notes) !== WHOLE) throw new Error('An invention theme is one bar of 4/4');
  const natural = diatonicNotes(k);
  // Under V the minor key's 6̂ and 7̂ are raised (melodic minor going up), as the book's §30.7 asks.
  const raised =
    k.mode === 'minor'
      ? natural.map((n, d) => (d === 5 || d === 6 ? degreeNote(k, d + 1, true) : n))
      : natural;
  const dominantScale = options.raised ? raised : natural;
  const adjustments: ExpositionAdjustment[] = [];

  const state = (steps: number, scale: readonly PitchName[]) => ({
    notes: theme.notes.map((n) =>
      n.pitch ? { ...n, pitch: shiftSteps(n.pitch, steps, scale) } : { ...n },
    ),
    landing: shiftSteps(theme.landing, steps, scale),
  });
  const s1 = state(0, natural);
  const s2 = state(-7, natural);
  const s3 = state(4, dominantScale);
  const s4 = state(-3, dominantScale);
  const held = (p: Pitch): MelodyNote => ({ pitch: p, duration: WHOLE_NOTE });

  // The raised notes, as changes from the key's own notes (indices into each voice: the upper voice's second
  // statement follows the theme and one held note, the lower's follows the held tonic, a statement and a note).
  const n = theme.notes.length;
  if (k.mode === 'minor' && options.raised) {
    const pairs = [
      { bar: 2, voice: 'upper', plain: state(4, natural), made: s3, offset: n + 1 },
      { bar: 3, voice: 'lower', plain: state(-3, natural), made: s4, offset: n + 2 },
    ] as const;
    for (const { bar, voice, plain, made, offset } of pairs) {
      const idx = theme.notes.flatMap((_, i) => {
        const [a, b] = [plain.notes[i]?.pitch, made.notes[i]?.pitch];
        return a && b && !samePitch(a, b) ? [i] : [];
      });
      if (idx.length > 0)
        adjustments.push({
          bar,
          voice,
          reason: 'raised',
          notes: idx.map((i) => i + offset),
          from: idx.map((i) => plain.notes[i]?.pitch as Pitch),
          to: idx.map((i) => made.notes[i]?.pitch as Pitch),
        });
    }
  }

  // The bass's landings: 5̂ under V in bar 3, 1̂ under I in bar 5.
  let bass3 = s2.landing;
  let bass5 = s4.landing;
  if (options.landing) {
    const want3 = nearestDegree(k, 5, pitchToMidi(bass3));
    if (!samePitch(want3, bass3)) {
      adjustments.push({
        bar: 2,
        voice: 'lower',
        reason: 'landing',
        notes: [],
        from: [bass3],
        to: [want3],
      });
      bass3 = want3;
    }
    const want5 = nearestDegree(k, 1, pitchToMidi(bass5));
    if (!samePitch(want5, bass5)) {
      adjustments.push({
        bar: 4,
        voice: 'lower',
        reason: 'landing',
        notes: [],
        from: [bass5],
        to: [want5],
      });
      bass5 = want5;
    }
  }

  const firstBass = s2.notes.find((n) => n.pitch)?.pitch as Pitch;
  const lower: MelodyNote[] = [
    held(nearestDegree(k, 1, pitchToMidi(firstBass))),
    ...s2.notes,
    held(bass3),
    ...s4.notes,
    held(bass5),
  ];
  // The end: 3̂ a 10th above the bass.
  const top = nearestDegree(k, 3, pitchToMidi(bass5) + 16);
  const upper: MelodyNote[] = [
    ...s1.notes,
    held(s1.landing),
    ...s3.notes,
    held(s3.landing),
    held(top),
  ];
  // Landing adjustments point at the held notes.
  for (const a of adjustments)
    if (a.reason === 'landing') a.notes = [a.bar === 2 ? 1 + n : lower.length - 1];

  return {
    upper,
    lower,
    statements: [
      { bar: 0, voice: 'upper', level: 'tonic' },
      { bar: 1, voice: 'lower', level: 'tonic' },
      { bar: 2, voice: 'upper', level: 'dominant' },
      { bar: 3, voice: 'lower', level: 'dominant' },
    ],
    adjustments: adjustments.sort((a, b) => a.bar - b.bar),
    harmony: EXPOSITION_HARMONY.map((h) => (k.mode === 'minor' && h === 'I' ? 'i' : h)),
  };
}
