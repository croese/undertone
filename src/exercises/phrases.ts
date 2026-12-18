/**
 * Pieces of two to four phrases (book ch. 13, M8b), built from the openings and endings in `content/phrases.ts`:
 * the melody and chords in a key, the bass, the sound, the staff and the timeline. Used by the phrase drill
 * (`generators/phrase.ts`) and the lesson widget (`PhraseDiagram`), so the two always agree.
 *
 * A phrase is written "opening/ending", e.g. "step-down/hc-plain"; its cadence is the ending's. `pieceProblems`
 * says what's wrong with a combination: the generator only uses pieces with none, and a test checks every
 * lesson piece.
 */
import { PHRASE_ENDINGS, PHRASE_OPENINGS } from '../content/phrases';
import type { CpMark, CpStaffLine } from '../engine/counterpoint';
import { C_MAJOR, type KeyContext } from '../engine/key';
import {
  type MelodyNote,
  melodyClef,
  melodySound,
  melodyStaffLine,
  melodyTicks,
  moveToKey,
  parseMelody,
} from '../engine/melody';
import {
  harmonyBass,
  harmonySound,
  type HarmonySpan,
  onsets,
  outerVoiceFaults,
  parseHarmony,
  prettyNumeral,
} from '../engine/nct';
import {
  aCadence,
  CADENCE_ABBR,
  CADENCE_NAMES,
  cadenceAt,
  classifyPhrases,
  PHRASE_FORM_NAMES,
  phraseLetters,
  type PhraseInfo,
} from '../engine/phrase';
import { intervalBetween, ordinal } from '../engine/interval';
import { formatPitch, pitchToMidi } from '../engine/pitch';
import { WHOLE } from '../engine/rhythm';
import type { TimedNote } from '../engine/rhythmPlayback';
import { sequence, type Timeline, type TimelineRow } from '../engine/timeline';

export const QUARTER_SECONDS = 0.5;
const QUARTER = WHOLE / 4;
/** Every phrase is four bars. */
export const PHRASE_BARS = 4;

export const OPENING_IDS = PHRASE_OPENINGS.map((o) => o.id);
export const ENDING_IDS = PHRASE_ENDINGS.map((e) => e.id);

export interface PhraseSpec {
  opening: string;
  ending: string;
}

export interface BuiltPhrase {
  spec: PhraseSpec;
  info: PhraseInfo;
  /** The whole phrase, its cadence included (what `cadenceAt` reads). */
  melody: MelodyNote[];
  /** Its own chords, from 0. */
  spans: HarmonySpan[];
  /** What it adds to the piece: all of it, or, elided, all but the last bar (the next phrase's first). */
  notes: MelodyNote[];
  chords: HarmonySpan[];
  /** Where it starts in the piece, in beats. */
  start: number;
  /** Its length in beats, the shared bar included. */
  beats: number;
}

export interface PhrasePiece {
  key: KeyContext;
  phrases: BuiltPhrase[];
  melody: MelodyNote[];
  spans: HarmonySpan[];
  bass: MelodyNote[];
}

/** "step-down/hc-plain iac-third…" → specs. */
export function parseSpecs(text: string): PhraseSpec[] {
  return text
    .trim()
    .split(/\s+/)
    .map((t) => {
      const [opening = '', ending = ''] = t.split('/');
      return { opening, ending };
    });
}

export const formatSpecs = (specs: readonly PhraseSpec[]) =>
  specs.map((s) => `${s.opening}/${s.ending}`).join(' ');

function parts(spec: PhraseSpec) {
  const o = PHRASE_OPENINGS.find((x) => x.id === spec.opening);
  const e = PHRASE_ENDINGS.find((x) => x.id === spec.ending);
  if (!o) throw new Error(`Unknown phrase opening "${spec.opening}"`);
  if (!e) throw new Error(`Unknown phrase ending "${spec.ending}"`);
  return { o, e };
}

/** The notes that start before `ticks`. */
function upTo(notes: readonly MelodyNote[], ticks: number): MelodyNote[] {
  const starts = onsets(notes);
  return notes.filter((_, i) => (starts[i] ?? 0) < ticks);
}

/**
 * The phrases, in `k` (the material is in C major and keeps its scale degrees). `elide` (book §13.7): each phrase's
 * last bar is also the next one's first, so the next begins where the cadence arrives. Use it with endings on a
 * whole bar of I and openings that begin on I with the cadence's note.
 */
export function buildPiece(
  specs: readonly PhraseSpec[],
  k: KeyContext,
  { elide = false }: { elide?: boolean } = {},
): PhrasePiece {
  let start = 0;
  const phrases = specs.map((spec, i): BuiltPhrase => {
    const { o, e } = parts(spec);
    const melody = moveToKey(parseMelody(`${o.melody} ${e.melody}`), C_MAJOR, k);
    const spans = parseHarmony(`${o.harmony} ${e.harmony}`, k);
    const beats = melodyTicks(melody) / QUARTER;
    const played = elide && i < specs.length - 1 ? beats - 4 : beats;
    const built: BuiltPhrase = {
      spec,
      info: { opening: spec.opening, cadence: e.cadence },
      melody,
      spans,
      notes: upTo(melody, played * QUARTER),
      chords: spans.filter((s) => s.start < played * QUARTER),
      start,
      beats,
    };
    start += played;
    return built;
  });
  const melody = phrases.flatMap((p) => p.notes);
  const spans = parseHarmony(
    phrases.map((p) => p.chords.map((c) => `${c.label}/${chordValue(c)}`).join(' ')).join(' '),
    k,
  );
  return { key: k, phrases, melody, spans, bass: harmonyBass(spans, { melody, key: k }) };
}

/** A chord's length as a note value, as `parseHarmony` reads it. */
function chordValue(c: HarmonySpan): string {
  const quarters = (c.end - c.start) / QUARTER;
  const values: Record<number, string> = { 4: 'w', 3: 'h.', 2: 'h', 1.5: 'q.', 1: 'q', 0.5: '8' };
  const v = values[quarters];
  if (!v) throw new Error(`A chord can't last ${String(quarters)} beats`);
  return v;
}

/** Whether phrases share a bar (built with `elide`). */
export const isElided = (piece: PhrasePiece) =>
  piece.phrases.some(
    (p, i) =>
      i > 0 && p.start < (piece.phrases[i - 1]?.start ?? 0) + (piece.phrases[i - 1]?.beats ?? 0),
  );

export const pieceInfos = (piece: PhrasePiece) => piece.phrases.map((p) => p.info);

/**
 * What's wrong with the piece, if anything: part-writing faults between melody and bass within a phrase, a phrase whose cadence
 * doesn't read as its ending's, a melody leap over an octave or out of a singable range, a bass below C2,
 * leaping over an octave, or leaping by an augmented interval (F–B, a tritone: PR 21 review).
 */
export function pieceProblems(piece: PhrasePiece): string[] {
  const problems: string[] = [];
  // Part-writing within each phrase: across a phrase break a half cadence's leading tone needn't rise.
  let at = 0;
  for (const p of piece.phrases) {
    const bass = piece.bass.slice(at, at + p.chords.length);
    at += p.chords.length;
    problems.push(...outerVoiceFaults(p.notes, bass, p.chords, piece.key));
  }
  for (const [i, p] of piece.phrases.entries()) {
    const read = cadenceAt(p.spans, p.melody, piece.key);
    if (read !== p.info.cadence)
      problems.push(
        `Phrase ${String(i + 1)} should end with a ${CADENCE_ABBR[p.info.cadence]} but reads as ${read ? CADENCE_ABBR[read] : 'no cadence'}.`,
      );
  }
  const mel = piece.melody.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []));
  if (mel.some((m) => m < 57 || m > 84)) problems.push('The melody goes out of range.');
  mel.slice(1).forEach((m, i) => {
    if (Math.abs(m - (mel[i] ?? m)) > 12) problems.push('The melody leaps more than an octave.');
  });
  const bass = piece.bass.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []));
  if (bass.some((m) => m < 36)) problems.push('The bass goes below C2.');
  bass.slice(1).forEach((m, i) => {
    if (Math.abs(m - (bass[i] ?? m)) > 12) problems.push('The bass leaps more than an octave.');
  });
  const bassPitches = piece.bass.flatMap((n) => (n.pitch ? [n.pitch] : []));
  bassPitches.slice(1).forEach((b, i) => {
    const a = bassPitches[i];
    if (!a) return;
    const { number, quality } = intervalBetween(a, b);
    if (quality === 'A' || quality === 'AA')
      problems.push(
        `The bass leaps by an augmented ${ordinal(number)}, ${formatPitch(a)}–${formatPitch(b)}.`,
      );
  });
  return problems;
}

/** The piece as sound: chords, bass and melody. */
export function pieceSound(piece: PhrasePiece, quarterSeconds = QUARTER_SECONDS): TimedNote[] {
  return [
    ...harmonySound(piece.spans, quarterSeconds, {
      bass: piece.bass,
      melody: piece.melody,
      key: piece.key,
    }),
    ...melodySound(piece.bass, quarterSeconds),
    ...melodySound(piece.melody, quarterSeconds),
  ];
}

export interface LineOptions {
  /** Roman numerals under the bass. */
  numerals?: boolean;
  /** Over each phrase's first note: its letter ("a", "b′"), or its number when not revealed. */
  phraseLabels?: 'letters' | 'numbers' | 'none';
  /** The cadence over each phrase's last note. */
  cadences?: boolean;
  /** Phrases to highlight, by index (e.g. the one sounding). */
  marked?: readonly number[];
}

/** The melody over the bass, a phrase a system (`barsPerSystem: PHRASE_BARS`). */
export function pieceLines(piece: PhrasePiece, opts: LineOptions = {}): CpStaffLine[] {
  const letters = phraseLetters(pieceInfos(piece));
  const above: (string | undefined)[] = [];
  const marks: (CpMark | undefined)[] = [];
  let index = 0;
  const add = (at: number, text: string) => {
    above[at] = above[at] ? `${above[at] ?? ''} · ${text}` : text;
  };
  piece.phrases.forEach((p, i) => {
    const first = index;
    const elided = p.notes.length < p.melody.length;
    // Elided, the cadence arrives on the next phrase's first note.
    const last = index + p.notes.length - (elided ? 0 : 1);
    const label =
      opts.phraseLabels === 'letters'
        ? letters[i]
        : opts.phraseLabels === 'numbers'
          ? String(i + 1)
          : undefined;
    if (label) add(first, label);
    if (opts.cadences) add(last, CADENCE_ABBR[p.info.cadence]);
    if (opts.marked?.includes(i)) for (let j = first; j <= last; j++) marks[j] = 'selected';
    index += p.notes.length;
  });
  const starts = onsets(piece.bass);
  return [
    melodyStaffLine('Melody', melodyClef(piece.melody), piece.melody, marks, { above }),
    melodyStaffLine('Bass', 'bass', piece.bass, [], {
      below: opts.numerals
        ? starts.map((t) => {
            const label = piece.spans.find((s) => s.start === t)?.label;
            return label ? prettyNumeral(label) : undefined;
          })
        : [],
    }),
  ];
}

/** What each phrase does in the form, for the timeline's last row (null: no such row). */
function roles(piece: PhrasePiece): string[] | null {
  const form = classifyPhrases(pieceInfos(piece));
  switch (form) {
    case 'parallelPeriod':
    case 'contrastingPeriod':
      return ['Antecedent', 'Consequent'];
    case 'doublePeriod':
      return ['Antecedent group', 'Consequent group'];
    case 'repeatedPeriod':
      return ['Period', 'Period again'];
    default:
      return null;
  }
}

/**
 * The piece as a timeline: phrases (numbered, or with their letters and cadences when revealed), and, when
 * revealed, the cadences and the form.
 */
export function pieceTimeline(
  piece: PhrasePiece,
  reveal: boolean,
  quarterSeconds = QUARTER_SECONDS,
): Timeline {
  const letters = phraseLetters(pieceInfos(piece));
  const lastPhrase = piece.phrases.at(-1);
  const length = lastPhrase ? lastPhrase.start + lastPhrase.beats : 0;
  const spanOf = (p: BuiltPhrase, i: number) => ({
    start: p.start,
    end: p.start + p.beats,
    label: reveal ? (letters[i] as string) : `Phrase ${String(i + 1)}`,
    detail: reveal
      ? `Phrase ${String(i + 1)}, ${letters[i] ?? ''}, ending with ${aCadence(p.info.cadence)}`
      : `Phrase ${String(i + 1)}`,
  });
  // Elided phrases overlap by a bar, so each gets its own row.
  const rows: TimelineRow[] = isElided(piece)
    ? piece.phrases.map((p, i) => ({ name: `Phrase ${String(i + 1)}`, spans: [spanOf(p, i)] }))
    : [{ name: 'Phrases', spans: piece.phrases.map(spanOf) }];
  if (reveal) {
    rows.push({
      name: 'Cadences',
      spans: piece.phrases.map((p) => ({
        start: p.start + p.beats - 4,
        end: p.start + p.beats,
        label: CADENCE_ABBR[p.info.cadence],
        detail: CADENCE_NAMES[p.info.cadence],
      })),
    });
    const form = classifyPhrases(pieceInfos(piece));
    const parts = roles(piece);
    // Elided, an antecedent and its consequent overlap: the form is named on one span instead.
    if (parts && !isElided(piece)) {
      const half = parts.length === 2 && piece.phrases.length === 4 ? 2 : 1;
      rows.push({
        name: form ? PHRASE_FORM_NAMES[form] : 'Form',
        spans: sequence(
          parts.map((label, i) => {
            const group = piece.phrases.slice(i * half, (i + 1) * half);
            return [label, group.reduce((a, p) => a + p.beats, 0)] as const;
          }),
        ),
      });
    } else if (form) {
      rows.push({
        name: 'Form',
        spans: [{ start: 0, end: length, label: PHRASE_FORM_NAMES[form] }],
      });
    }
  }
  return {
    rows,
    length,
    beatsPerBar: 4,
    secondsPerBeat: quarterSeconds,
    ...(isElided(piece) ? { nowRows: piece.phrases.length } : {}),
  };
}
