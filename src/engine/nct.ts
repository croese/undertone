/**
 * Non-chord tones in a melody (book ch. 10, M8a; DECISIONS "M8a decisions"). A melody over chords: each note is
 * a chord tone of the chord sounding when it starts, or a non-chord tone (NCT) named by its shape: how it's
 * reached and left (the same note, a step or a leap) and whether it's accented.
 *
 * | NCT                 | reached by | left by                        | accent        |
 * |---------------------|------------|--------------------------------|---------------|
 * | passing tone        | step       | step, the same direction       | either        |
 * | neighbor tone       | step       | step back                      | either        |
 * | appoggiatura        | leap       | step                           | accented      |
 * | incomplete neighbor | leap       | step                           | unaccented    |
 * | escape tone         | step       | leap the other way             | either        |
 * | anticipation        | step       | the same note (the next chord) | either        |
 * | pedal point         | same note  | same note                      | either        |
 * | suspension          | same note  | step down                      | either        |
 * | retardation         | same note  | step up                        | either        |
 *
 * Two NCTs in a row are a double neighbor (a step to one side, the other side, back) or two passing tones (a
 * scale between chord tones a 4th apart). The incomplete neighbor is the book's "utility" tone, undefined
 * there (§10.11); here it's the shape no other type fits: reached by leap, left by step, unaccented.
 *
 * A note is **accented** when it starts on a beat, and on a stronger one than the note it moves to (beat 1 over
 * beat 3 over beats 2 and 4 over the "and"s), so a suspension on a downbeat is accented and a passing eighth on
 * an "and" isn't; nor is a sixteenth on an "and". **Chromatic** means outside the key (minor's raised 6̂ and 7̂ count as in the key).
 */
import type { ChordId } from './chord';
import { intervalBetween } from './interval';
import { isInKey, type KeyContext } from './key';
import { parseRoman } from './roman';
import { isStep, type MelodyNote } from './melody';
import {
  formatPitch,
  letterIndex,
  type Pitch,
  pitchToMidi,
  samePitch,
  samePitchName,
  staffStep,
} from './pitch';
import { type Duration, durationTicks, type NoteValue, WHOLE } from './rhythm';
import type { TimedNote } from './rhythmPlayback';

export const NCT_KINDS = [
  'passing',
  'neighbor',
  'appoggiatura',
  'escape',
  'doubleNeighbor',
  'anticipation',
  'pedal',
  'suspension',
  'retardation',
  'incompleteNeighbor',
] as const;
export type NctKind = (typeof NCT_KINDS)[number];

/** The book's names (ch. 10), in its order. */
export const NCT_NAMES: Record<NctKind, string> = {
  passing: 'Passing tone',
  neighbor: 'Neighbour tone',
  appoggiatura: 'Appoggiatura',
  escape: 'Escape tone',
  doubleNeighbor: 'Double neighbour',
  anticipation: 'Anticipation',
  pedal: 'Pedal point',
  suspension: 'Suspension',
  retardation: 'Retardation',
  incompleteNeighbor: 'Incomplete neighbour',
};

/** Short labels for the staff (Open Music Theory's, with DN and IN added). */
export const NCT_LABELS: Record<NctKind, string> = {
  passing: 'PT',
  neighbor: 'NT',
  appoggiatura: 'APP',
  escape: 'ET',
  doubleNeighbor: 'DN',
  anticipation: 'ANT',
  pedal: 'PED',
  suspension: 'SUS',
  retardation: 'RET',
  incompleteNeighbor: 'IN',
};

/** A chord and the ticks it sounds for, [start, end), from the start of the melody. */
export interface HarmonySpan {
  start: number;
  end: number;
  chord: ChordId;
  /** How it's written under the staff, e.g. "V7" or "G7". */
  label: string;
}

/**
 * How a melody moves from one note to the next. `odd`: the letters and the sound disagree (a diminished 2nd,
 * B♭–A♯, sounds like a repeated note; a diminished 3rd, C♯–E♭, like a step; an augmented 2nd, F–G♯, is written
 * as a step but sounds like a leap of a minor 3rd). No NCT is reached or left that way.
 */
export type Motion = 'same' | 'step' | 'leap' | 'odd';

export type NoteReading =
  | { kind: 'rest' }
  | { kind: 'chordTone' }
  /** Not a chord tone, and no NCT's shape fits. */
  | { kind: 'unexplained'; reached: Motion | null; left: Motion | null }
  | {
      kind: NctKind;
      accented: boolean;
      chromatic: boolean;
      /** A neighbor above its main note (false: below). */
      upper?: boolean;
      /** A suspension's interval above the bass and its resolution: "4–3", "7–6", "9–8". */
      figure?: string;
    };

const QUARTER = WHOLE / 4;

/**
 * Chords with their lengths, as Roman numerals: `I/h V7/h I/w` (values as in melodies, `w h q 8`, dotted with
 * `.`). A numeral the key can't read throws.
 */
export function parseHarmony(text: string, key: KeyContext): HarmonySpan[] {
  let at = 0;
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const m = /^(.+)\/(w|h|q|8)(\.?)$/.exec(token);
      if (!m) throw new Error(`Not a chord and length: "${token}" in "${text}"`);
      const label = m[1] as string;
      const chord = parseRoman(label, key);
      if (!chord) throw new Error(`Not a Roman numeral in this key: "${label}"`);
      const length = durationTicks({ value: m[2] as NoteValue, dots: m[3] ? 1 : 0 });
      const span = { start: at, end: at + length, chord, label };
      at += length;
      return span;
    });
}

/** Where each note starts, in ticks. */
export function onsets(notes: readonly MelodyNote[]): number[] {
  let at = 0;
  return notes.map((n) => {
    const start = at;
    at += durationTicks(n.duration);
    return start;
  });
}

/** How strong a moment in 4/4 is: 4 on beat 1, 3 on beat 3, 2 on beats 2 and 4, 1 on an "and", 0 between. */
export function metricWeight(tick: number): number {
  if (tick % WHOLE === 0) return 4;
  if (tick % (WHOLE / 2) === 0) return 3;
  if (tick % QUARTER === 0) return 2;
  if (tick % (QUARTER / 2) === 0) return 1;
  return 0;
}

export function harmonyAt(spans: readonly HarmonySpan[], tick: number): HarmonySpan | undefined {
  return spans.find((s) => tick >= s.start && tick < s.end);
}

export const isChordTone = (p: Pitch, chord: ChordId) =>
  chord.tones.some((t) => samePitchName(t, p));

/**
 * Same note, a step (diatonic, or a chromatic half step on the same letter), or a leap, judged by the letters
 * and by the sound: when they disagree (a diminished 2nd or 3rd, an augmented 2nd), it's `odd`.
 */
export function motion(a: Pitch, b: Pitch): Motion {
  if (samePitch(a, b)) return 'same';
  if (isStep(a, b)) return 'step';
  const semis = Math.abs(pitchToMidi(a) - pitchToMidi(b));
  const letters = Math.abs(staffStep(b) - staffStep(a));
  if (letters === 0) return semis === 1 ? 'step' : 'odd';
  const bySound = semis === 0 ? 0 : semis <= 2 ? 1 : 2;
  const byLetter = letters === 1 ? 1 : 2;
  return bySound === byLetter ? 'leap' : 'odd';
}

const direction = (a: Pitch, b: Pitch) => Math.sign(pitchToMidi(b) - pitchToMidi(a));

/** The suspension's figure: its generic interval above the bass, compound ones reduced except the 9th. */
function figureOf(p: Pitch, bass: ChordId['bass']): string {
  const n = ((((letterIndex(p.letter) - letterIndex(bass.letter)) % 7) + 7) % 7) + 1;
  const top = n === 2 ? 9 : n;
  return `${String(top)}–${String(top - 1)}`;
}

/**
 * Read every note of `notes` over `spans`. A rest breaks the line: the notes either side of it are read as if
 * the melody started or ended there.
 */
export function readMelody(
  notes: readonly MelodyNote[],
  spans: readonly HarmonySpan[],
  key: KeyContext,
): NoteReading[] {
  const at = onsets(notes);
  const chordOf = (i: number) => harmonyAt(spans, at[i] ?? 0)?.chord;
  const pitchOf = (i: number) => notes[i]?.pitch ?? null;
  const isNct = (i: number) => {
    const p = pitchOf(i);
    const c = chordOf(i);
    return p !== null && c !== undefined && !isChordTone(p, c);
  };
  const out: NoteReading[] = notes.map((n, i) => {
    if (!n.pitch) return { kind: 'rest' };
    const c = chordOf(i);
    return !c || isChordTone(n.pitch, c)
      ? { kind: 'chordTone' }
      : { kind: 'unexplained', reached: null, left: null };
  });
  // Accented: on a beat, and stronger than where the next note starts. A note on an "and" or between is never
  // accented, even before a sixteenth (the first note of a double neighbour).
  const accentedAt = (i: number) => {
    const here = metricWeight(at[i] ?? 0);
    const next = at[i + 1];
    return here >= 2 && (next === undefined || here > metricWeight(next));
  };
  const chromatic = (p: Pitch) => !isInKey(p, key);

  for (let i = 0; i < notes.length; i++) {
    const x = pitchOf(i);
    if (!x || !isNct(i)) continue;
    const p = pitchOf(i - 1);
    const n = pitchOf(i + 1);
    const base = { accented: accentedAt(i), chromatic: chromatic(x) };

    // Two NCTs in a row: a double neighbor, or two passing tones.
    const y = pitchOf(i + 1);
    const after = pitchOf(i + 2);
    if (p && y && after && isNct(i + 1) && out[i]?.kind === 'unexplained') {
      const d1 = direction(p, x);
      const d2 = direction(p, y);
      if (
        samePitch(p, after) &&
        motion(p, x) === 'step' &&
        motion(p, y) === 'step' &&
        d1 === -d2 &&
        d1 !== 0
      ) {
        out[i] = { kind: 'doubleNeighbor', ...base, upper: d1 > 0 };
        out[i + 1] = {
          kind: 'doubleNeighbor',
          accented: accentedAt(i + 1),
          chromatic: chromatic(y),
          upper: d2 > 0,
        };
        i++;
        continue;
      }
      const d = direction(p, x);
      if (
        motion(p, x) === 'step' &&
        motion(x, y) === 'step' &&
        motion(y, after) === 'step' &&
        d !== 0 &&
        direction(x, y) === d &&
        direction(y, after) === d
      ) {
        out[i] = { kind: 'passing', ...base };
        out[i + 1] = { kind: 'passing', accented: accentedAt(i + 1), chromatic: chromatic(y) };
        i++;
        continue;
      }
    }

    const reached = p ? motion(p, x) : null;
    const left = n ? motion(x, n) : null;
    let reading: NoteReading = { kind: 'unexplained', reached, left };
    if (p && n && reached && left) {
      const into = direction(p, x);
      const away = direction(x, n);
      if (reached === 'step' && left === 'step') {
        reading =
          into === away
            ? { kind: 'passing', ...base }
            : { kind: 'neighbor', ...base, upper: into > 0 };
      } else if (reached === 'leap' && left === 'step') {
        reading = { kind: base.accented ? 'appoggiatura' : 'incompleteNeighbor', ...base };
      } else if (reached === 'step' && left === 'leap' && into === -away) {
        reading = { kind: 'escape', ...base };
      } else if (reached === 'step' && left === 'same') {
        // An anticipation belongs to the next chord: a note of the chord to come, sounded early.
        const nextChord = chordOf(i + 1);
        if (nextChord && nextChord !== chordOf(i) && isChordTone(x, nextChord))
          reading = { kind: 'anticipation', ...base };
      } else if (reached === 'same' && left === 'same') {
        reading = { kind: 'pedal', ...base };
      } else if (reached === 'same' && left === 'step') {
        const c = chordOf(i);
        reading =
          away < 0
            ? { kind: 'suspension', ...base, ...(c ? { figure: figureOf(x, c.bass) } : {}) }
            : { kind: 'retardation', ...base };
      }
    }
    out[i] = reading;
  }
  return out;
}

/** "a passing tone", "an appoggiatura": for sentences. */
export function nctArticle(kind: NctKind): string {
  const name = NCT_NAMES[kind].toLowerCase();
  return /^[aeiou]/.test(name) ? `an ${name}` : `a ${name}`;
}

const MOTION_WORDS: Record<Exclude<Motion, 'odd'>, string> = {
  same: 'the same note',
  step: 'step',
  leap: 'leap',
};

const ORDINALS = ['unison', '2nd', '3rd', '4th', '5th', '6th', '7th', '8ve'];

/** An `odd` move named by its interval: "an augmented 2nd", "a diminished 3rd". */
function oddWords(a: Pitch, b: Pitch): string {
  const iv = intervalBetween(a, b);
  const size = ORDINALS[iv.number - 1] ?? `${String(iv.number)}th`;
  return iv.quality === 'A' ? `an augmented ${size}` : `a diminished ${size}`;
}

/** Why a note reads as it does, e.g. "D5 is reached by step from C5 and left by step the same way, to E5". */
export function describeReading(
  notes: readonly MelodyNote[],
  i: number,
  reading: NoteReading,
): string {
  const x = notes[i]?.pitch;
  if (!x) return 'A rest.';
  const name = formatPitch(x);
  if (reading.kind === 'chordTone') return `${name} is a chord tone.`;
  if (reading.kind === 'rest') return 'A rest.';
  const p = notes[i - 1]?.pitch;
  const n = notes[i + 1]?.pitch;
  const how = (m: Motion, other: Pitch, from: boolean) =>
    m === 'same'
      ? `${from ? 'held or repeated from' : 'held or repeated into'} ${formatPitch(other)}`
      : `${from ? 'reached by' : 'left by'} ${m === 'odd' ? oddWords(other, x) : MOTION_WORDS[m]} ${from ? 'from' : 'to'} ${formatPitch(other)}`;
  const shape = [p ? how(motion(p, x), p, true) : null, n ? how(motion(x, n), n, false) : null]
    .filter(Boolean)
    .join(' and ');
  if (reading.kind === 'unexplained')
    return `${name} isn't in the chord, and no non-chord tone has its shape${shape ? ` (${shape})` : ''}.`;
  // A pedal is held through beats strong and weak, so its accent says nothing.
  const accent = reading.kind === 'pedal' ? null : reading.accented ? 'accented' : 'unaccented';
  const extra = reading.kind === 'suspension' && reading.figure ? ` (${reading.figure})` : '';
  return `${name} isn't in the chord: ${shape}${accent ? `, ${accent}` : ''}, so it's ${nctArticle(reading.kind)}${extra}.`;
}

/** Which beat a tick is on, for sentences: "beat 3", "the and of beat 2". */
export function beatName(tick: number): string {
  const inBar = tick % WHOLE;
  const beat = Math.floor(inBar / QUARTER) + 1;
  const bar = Math.floor(tick / WHOLE) + 1;
  const off = inBar % QUARTER;
  const where =
    off === 0
      ? `beat ${String(beat)}`
      : off === QUARTER / 2
        ? `the "and" of beat ${String(beat)}`
        : `beat ${String(beat)}`;
  return `bar ${String(bar)}, ${where}`;
}

/** The staff step distance between two pitches (positive: b is higher). */
export const stepsBetween = (a: Pitch, b: Pitch) => staffStep(b) - staffStep(a);

const SPAN_VALUES: readonly Duration[] = (['w', 'h', 'q', '8'] as const).flatMap((value) => [
  { value, dots: 0 as const },
  { value, dots: 1 as const },
]);

/** A span's length as one note value (w, h, q, 8, dotted or not); a span no single value fits throws. */
function spanDuration(ticks: number): Duration {
  const d = SPAN_VALUES.find((v) => durationTicks(v) === ticks);
  if (!d) throw new Error(`No single note lasts ${String(ticks)} ticks`);
  return d;
}

/** The note of `notes` sounding at `tick`, if any (a rest counts as none). */
export function soundingAt(notes: readonly MelodyNote[], tick: number): Pitch | null {
  const at = onsets(notes);
  for (let i = notes.length - 1; i >= 0; i--)
    if ((at[i] ?? 0) <= tick)
      return tick < (at[i] ?? 0) + durationTicks((notes[i] as MelodyNote).duration)
        ? (notes[i]?.pitch ?? null)
        : null;
  return null;
}

const pitchClass = (p: Pitch) => ((pitchToMidi(p) % 12) + 12) % 12;

/** The lowest an accompaniment note goes: C3. Close 3rds lower than that are muddy. */
const ACCOMPANIMENT_FLOOR = 48;

/** The lowest melody note sounding at any time in [start, end), or null when the melody rests throughout. */
function lowestMelodyIn(melody: readonly MelodyNote[], start: number, end: number): number | null {
  const at = onsets(melody);
  const midis = melody.flatMap((n, i) => {
    const from = at[i] ?? 0;
    const to = from + durationTicks(n.duration);
    return n.pitch && from < end && to > start ? [pitchToMidi(n.pitch)] : [];
  });
  return midis.length > 0 ? Math.min(...midis) : null;
}

/** For each chord with a suspension or appoggiatura, the pitch classes they resolve to. */
function resolutionsLeftOut(
  spans: readonly HarmonySpan[],
  melody: readonly MelodyNote[] | undefined,
  key: KeyContext | undefined,
): Map<HarmonySpan, Set<number>> {
  const omit = new Map<HarmonySpan, Set<number>>();
  if (!melody || !key) return omit;
  const at = onsets(melody);
  readMelody(melody, spans, key).forEach((r, i) => {
    const to = melody[i + 1]?.pitch;
    const span = harmonyAt(spans, at[i] ?? 0);
    if ((r.kind === 'suspension' || r.kind === 'appoggiatura') && to && span) {
      const set = omit.get(span) ?? new Set<number>();
      set.add(pitchClass(to));
      omit.set(span, set);
    }
  });
  return omit;
}

/**
 * One chord's accompaniment, as MIDI: each tone (but those `left` out) in the lowest place above both the bass
 * and C3, and below the lowest melody note sounding during the chord; a tone with no room there is dropped.
 */
function voiceChord(
  s: HarmonySpan,
  bassMidi: number | null,
  melody: readonly MelodyNote[] | undefined,
  left: Set<number> | undefined,
): number[] {
  const floor = Math.max(bassMidi ?? 50, ACCOMPANIMENT_FLOOR - 1);
  const ceiling = (melody ? lowestMelodyIn(melody, s.start, s.end) : null) ?? Infinity;
  return s.chord.tones
    .filter((t) => !left?.has(pitchClass({ ...t, octave: 4 })))
    .map((t) => {
      let m = pitchToMidi({ ...t, octave: 0 });
      while (m <= floor) m += 12;
      return m;
    })
    .filter((m) => m < ceiling);
}

/** The lowest a generated bass goes: C2. */
const LOWEST_BASS = 36;

/**
 * A bass line for the chords: each chord's bass note for as long as it lasts, in octave 1, 2 or 3 but never below
 * C2, the first near D3 and each next one in the octave nearest the last. Given the melody (and key, for the notes
 * `harmonySound` leaves out), the octave is chosen, in this order: one that leaves room for at least two
 * accompaniment notes between bass and melody; one within an octave of the last bass note; the nearest.
 */
export function harmonyBass(
  spans: readonly HarmonySpan[],
  context: { melody?: readonly MelodyNote[]; key?: KeyContext } = {},
): MelodyNote[] {
  const omit = resolutionsLeftOut(spans, context.melody, context.key);
  let last = 50; // D3
  return spans.map((s) => {
    const options = [1, 2, 3]
      .map((octave): Pitch => ({ ...s.chord.bass, octave }))
      .filter((p) => pitchToMidi(p) >= LOWEST_BASS);
    // Lower is better: [no room for two notes, a leap past an octave, the distance].
    const cost = (p: Pitch) => {
      const m = pitchToMidi(p);
      const cramped =
        context.melody && voiceChord(s, m, context.melody, omit.get(s)).length < 2 ? 1 : 0;
      return [cramped, Math.abs(m - last) > 12 ? 1 : 0, Math.abs(m - last)];
    };
    const better = (a: number[], b: number[]) => {
      const i = a.findIndex((x, j) => x !== b[j]);
      return i >= 0 && (a[i] ?? 0) < (b[i] ?? 0);
    };
    const pitch = options.reduce((best, p) => (better(cost(p), cost(best)) ? p : best));
    last = pitchToMidi(pitch);
    return { pitch, duration: spanDuration(s.end - s.start) };
  });
}

/**
 * The chords as soft block chords for playback under the melody and bass (`voiceChord`): each tone above both
 * the bass sounding at the chord's start (`harmonyBass` when no bass is given) and C3, so no accompaniment note
 * goes under the bass, a root-position chord never sounds inverted, and close 3rds stay out of the low register.
 * Given the melody, every tone also stays below the lowest melody note sounding during the chord (a tone with no
 * room is left out; `harmonyBass` given the melody leaves room for two). Given the key too, a chord under a
 * suspension or an appoggiatura leaves out the note the NCT resolves to (the bass still has it, for a 9–8), so
 * the clash isn't resolved early underneath. Times in seconds, a quarter lasting `quarterSeconds`.
 */
export function harmonySound(
  spans: readonly HarmonySpan[],
  quarterSeconds: number,
  context: { bass?: readonly MelodyNote[]; melody?: readonly MelodyNote[]; key?: KeyContext } = {},
): TimedNote[] {
  const bass = context.bass ?? harmonyBass(spans, context);
  const omit = resolutionsLeftOut(spans, context.melody, context.key);
  return spans.map((s) => {
    const low = soundingAt(bass, s.start);
    return {
      midis: voiceChord(s, low ? pitchToMidi(low) : null, context.melody, omit.get(s)),
      start: (s.start / QUARTER) * quarterSeconds,
      length: ((s.end - s.start) / QUARTER) * quarterSeconds,
    };
  });
}

const TONIC_LABEL = /^[Ii](?![IiVv])/;
const DOMINANT_LABEL = /^V(?![Ii])/;

/**
 * Part-writing faults between the melody and the bass, for generated and lesson melodies (book §26.2–26.3):
 * parallel 5ths or octaves where the chord changes (the melody's last note in one chord and its first in the
 * next, against the bass at those moments), a leading tone in the melody at V→I that doesn't go up to the
 * tonic, and melodic 7ths. Each fault as a sentence; none: [].
 */
export function outerVoiceFaults(
  melody: readonly MelodyNote[],
  bass: readonly MelodyNote[],
  spans: readonly HarmonySpan[],
  key: KeyContext,
): string[] {
  const faults: string[] = [];
  const at = onsets(melody);
  const sounding = melody.map((n, i) => ({ pitch: n.pitch, at: at[i] ?? 0 }));
  const lastIn = (s: HarmonySpan) =>
    [...sounding].reverse().find((n) => n.pitch && n.at < s.end && n.at >= s.start);
  for (let i = 1; i < spans.length; i++) {
    const a = spans[i - 1] as HarmonySpan;
    const b = spans[i] as HarmonySpan;
    const m1 = lastIn(a);
    const m2 = soundingAt(melody, b.start);
    const b1 = m1 ? soundingAt(bass, m1.at) : null;
    const b2 = soundingAt(bass, b.start);
    if (m1?.pitch && m2 && b1 && b2) {
      const i1 = (((pitchToMidi(m1.pitch) - pitchToMidi(b1)) % 12) + 12) % 12;
      const i2 = (((pitchToMidi(m2) - pitchToMidi(b2)) % 12) + 12) % 12;
      // Parallel: both move the same way (5ths or octaves by contrary motion are left alone).
      const up = Math.sign(pitchToMidi(m2) - pitchToMidi(m1.pitch));
      const parallel = up !== 0 && up === Math.sign(pitchToMidi(b2) - pitchToMidi(b1));
      if (parallel && i1 === i2 && (i1 === 0 || i1 === 7))
        faults.push(
          `Parallel ${i1 === 7 ? '5ths' : 'octaves'} from ${a.label} to ${b.label}: ${formatPitch(m1.pitch)}/${formatPitch(b1)} to ${formatPitch(m2)}/${formatPitch(b2)}.`,
        );
    }
    if (DOMINANT_LABEL.test(a.label) && TONIC_LABEL.test(b.label) && m1?.pitch) {
      const tonic = pitchClass({ ...key.tonic, octave: 4 });
      if (pitchClass(m1.pitch) === (tonic + 11) % 12) {
        const k = melody.findIndex((_, j) => (at[j] ?? 0) === m1.at);
        const next = melody
          .slice(k + 1)
          .find((n) => n.pitch && !samePitch(n.pitch, m1.pitch as Pitch));
        if (!next?.pitch || pitchToMidi(next.pitch) !== pitchToMidi(m1.pitch) + 1)
          faults.push(
            `The leading tone ${formatPitch(m1.pitch)} at ${a.label}–${b.label} doesn't go up to the tonic.`,
          );
      }
    }
  }
  const ps = melody.flatMap((n) => (n.pitch ? [n.pitch] : []));
  ps.slice(1).forEach((p, j) => {
    const prev = ps[j] as Pitch;
    if (Math.abs(staffStep(p) - staffStep(prev)) % 7 === 6)
      faults.push(`A melodic 7th, ${formatPitch(prev)} to ${formatPitch(p)}.`);
  });
  return faults;
}

const SUPER: Record<string, string> = {
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '9': '⁹',
};
const SUB: Record<string, string> = { '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇' };

/** A Roman numeral as it's printed: figures raised, a second figure lowered: "V7" → "V⁷", "I6/4" → "I⁶₄". */
export function prettyNumeral(text: string): string {
  const m = /^([♭♯]?[ivIV]+[°ø+M]*)(\d)(?:\/?(\d))?(.*)$/.exec(text);
  if (!m) return text;
  const [, numeral = '', top = '', bottom, rest = ''] = m;
  return `${numeral}${SUPER[top] ?? top}${bottom ? (SUB[bottom] ?? bottom) : ''}${rest}`;
}
