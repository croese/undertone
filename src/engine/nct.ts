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
 * A note is **accented** when it starts on a stronger beat than the note it moves to (beat 1 over beat 3 over
 * beats 2 and 4 over the "and"s), so a suspension on a downbeat is accented and a passing eighth on an "and"
 * isn't. **Chromatic** means outside the key (minor's raised 6̂ and 7̂ count as in the key).
 */
import type { ChordId } from './chord';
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

export type Motion = 'same' | 'step' | 'leap';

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

/** Same note, a step (diatonic, or a chromatic half step on the same letter), or a leap. */
export function motion(a: Pitch, b: Pitch): Motion {
  if (samePitch(a, b)) return 'same';
  if (isStep(a, b)) return 'step';
  if (a.letter === b.letter && Math.abs(pitchToMidi(a) - pitchToMidi(b)) === 1) return 'step';
  return 'leap';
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
  const accentedAt = (i: number) => {
    const next = at[i + 1];
    return next === undefined
      ? metricWeight(at[i] ?? 0) >= 2
      : metricWeight(at[i] ?? 0) > metricWeight(next);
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

const MOTION_WORDS: Record<Motion, string> = {
  same: 'the same note',
  step: 'step',
  leap: 'leap',
};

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
      : `${from ? 'reached by' : 'left by'} ${MOTION_WORDS[m]} ${from ? 'from' : 'to'} ${formatPitch(other)}`;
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

/**
 * A bass line for the chords: each chord's bass note for as long as it lasts, the first near D3 and each next
 * one in the octave nearest the last.
 */
export function harmonyBass(spans: readonly HarmonySpan[]): MelodyNote[] {
  let last = 50; // D3
  return spans.map((s) => {
    const options = [1, 2, 3].map((octave): Pitch => ({ ...s.chord.bass, octave }));
    const pitch = options.reduce((best, p) =>
      Math.abs(pitchToMidi(p) - last) < Math.abs(pitchToMidi(best) - last) ? p : best,
    );
    last = pitchToMidi(pitch);
    return { pitch, duration: spanDuration(s.end - s.start) };
  });
}

/**
 * The chords as soft block chords between the bass and the melody (their tones from E3 up, below E4), for
 * playback under the melody and bass. Times in seconds, a quarter lasting `quarterSeconds`.
 */
export function harmonySound(spans: readonly HarmonySpan[], quarterSeconds: number): TimedNote[] {
  return spans.map((s) => ({
    midis: s.chord.tones.map((t) => {
      const base = pitchToMidi({ ...t, octave: 3 });
      return base < 52 ? base + 12 : base;
    }),
    start: (s.start / QUARTER) * quarterSeconds,
    length: ((s.end - s.start) / QUARTER) * quarterSeconds,
  }));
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
