/**
 * Non-chord tones in a melody (book ch. 10, M8a; DECISIONS "M8a decisions"), with `engine/nct.ts` as the judge:
 * - read:  a melody over chords (Roman numerals under the bass), one note marked → which NCT, or a chord tone?
 * - hear:  the same, played; which NCT is in it? Only the types that are clear by ear.
 * - write: the melody with a gap → write the named NCT in it.
 *
 * Every melody is generated: a progression of four half-note chords (two bars), a line of chord tones in
 * quarters, then one figure of the asked type put in (a beat split into eighths, a suspension held over the
 * bar or half bar, a pedal held in the bass). The analyser then reads the result; a melody whose figure doesn't
 * read as asked, that leaps awkwardly, or that breaks a part-writing rule against the bass (`outerVoiceFaults`:
 * parallel 5ths or octaves at a chord change, a leading tone at V→I that doesn't rise to the tonic, a melodic
 * 7th) is thrown away and built again.
 */
import { z } from 'zod';
import { intervalBetween } from '../../engine/interval';
import { degreeNote, diatonicNotes, type KeyContext, keyId, parseKeyId } from '../../engine/key';
import {
  formatMelody,
  type MelodyNote,
  melodySound,
  melodyStaffLine,
  parseMelody,
  shiftSteps,
} from '../../engine/melody';
import {
  beatName,
  describeReading,
  harmonyBass,
  harmonySound,
  type HarmonySpan,
  isChordTone,
  NCT_KINDS,
  NCT_LABELS,
  NCT_NAMES,
  type NctKind,
  type NoteReading,
  nctArticle,
  onsets,
  outerVoiceFaults,
  parseHarmony,
  prettyNumeral,
  readMelody,
} from '../../engine/nct';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  pitchToMidi,
  staffStep,
} from '../../engine/pitch';
import type { Duration } from '../../engine/rhythm';
import type { CpMark, CpStaffLine } from '../../engine/counterpoint';
import { pick, type Rng, shuffle } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  Notation,
  Question,
  TimedSound,
} from '../framework/types';
import { randomKey } from './harmony';
import { parseWith } from './shared';

/** The types that are clear by ear (DECISIONS "M8a decisions"): hear mode asks only these. */
export const HEARABLE: readonly NctKind[] = [
  'passing',
  'neighbor',
  'appoggiatura',
  'anticipation',
  'pedal',
  'suspension',
];
/** A double neighbor is two notes, and a pedal point is in the bass: write mode asks for the others. */
const WRITABLE: readonly NctKind[] = NCT_KINDS.filter(
  (k) => k !== 'doubleNeighbor' && k !== 'pedal',
);

/** The suspensions the drill builds (the 2–3 is in the bass, and 6–5 is rare). */
const SUSPENSION_FIGURES = ['4–3', '7–6', '9–8'];

const nctParamsSchema = z.strictObject({
  kinds: z
    .array(z.enum(NCT_KINDS))
    .min(1)
    .default([...NCT_KINDS]),
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major', 'minor']),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(3),
  /** Read mode sometimes marks a chord tone, so "Chord tone" is an answer too. */
  chordTones: z.boolean().default(true),
});

export type NctParams = z.infer<typeof nctParamsSchema>;

/** Everything a question needs, as text, so it's stored and checked without the random choices. */
export interface NctData {
  key: string;
  harmony: string;
  melody: string;
  bass: string;
  /** The marked (or missing) note's index in its part. */
  target: number;
  part: 'melody' | 'bass';
  /** What the marked note is. */
  answer: NctKind | 'chordTone';
}

const QUARTER_SECONDS = 0.55;
const Q: Duration = { value: 'q', dots: 0 };
const E: Duration = { value: '8', dots: 0 };
const S: Duration = { value: '16', dots: 0 };
/** The melody's range: middle C to A5. */
const LOW = 60;
const HIGH = 81;

const MAJOR = [
  'I IV V I',
  'I vi ii V',
  'I ii6 V I',
  'I IV I V',
  'I vi IV V',
  'I V vi IV',
  'I IV ii V',
];
const MINOR = ['i iv V i', 'i VI iv V', 'i iv i V', 'i ii°6 V i', 'i VI ii°6 V'];
/** Progressions for a tonic pedal: the tonic is foreign to at least one chord. */
const PEDAL = { major: ['I IV V I', 'I ii V7 I'], minor: ['i iv V i', 'i iv V7 i'] };

const withLengths = (romans: string) =>
  romans
    .split(' ')
    .map((r) => `${r}/h`)
    .join(' ');

/** A step along the scale; in minor, the raised 7̂ over a dominant chord (harmonic minor), else natural. */
function stepper(key: KeyContext, spans: readonly HarmonySpan[]) {
  return (p: Pitch, dir: number, beat: number): Pitch => {
    const chord = spans[Math.floor(beat / 2)]?.chord;
    let scale = diatonicNotes(key);
    if (key.mode === 'minor' && chord) {
      const raised = degreeNote(key, 7, true);
      if (chord.tones.some((t) => t.letter === raised.letter && t.accidental === raised.accidental))
        scale = scale.map((n) => (n.letter === raised.letter ? raised : n));
    }
    return shiftSteps(p, dir, scale);
  };
}

/** A line of chord tones, one per beat, moving mostly by small steps. */
function skeleton(rng: Rng, spans: readonly HarmonySpan[]): Pitch[] {
  const out: Pitch[] = [];
  for (let beat = 0; beat < spans.length * 2; beat++) {
    const chord = spans[Math.floor(beat / 2)]?.chord;
    if (!chord) break;
    const options = chord.tones.flatMap((t) =>
      [4, 5]
        .map((octave): Pitch => ({ ...t, octave }))
        .filter((p) => pitchToMidi(p) >= LOW && pitchToMidi(p) <= HIGH - 2),
    );
    const prev = out.at(-1);
    const weighted = options.flatMap((p) => {
      if (!prev) return pitchToMidi(p) >= 67 && pitchToMidi(p) <= 74 ? [p] : [];
      const d = Math.abs(staffStep(p) - staffStep(prev));
      const w = d === 0 ? 1 : d <= 2 ? 4 : d <= 4 ? 2 : d <= 5 ? 1 : 0;
      return Array.from({ length: w }, () => p);
    });
    out.push(pick(rng, weighted.length > 0 ? weighted : options));
  }
  return out;
}

const diff = (a: Pitch, b: Pitch) => staffStep(b) - staffStep(a);
const note = (pitch: Pitch, duration: Duration, tie = false): MelodyNote =>
  tie ? { pitch, duration, tie: true } : { pitch, duration };

/** One figure of `kind` put into the line: the melody and the index of its (first) NCT, or null. */
function placeFigure(
  rng: Rng,
  kind: Exclude<NctKind, 'pedal'>,
  s: Pitch[],
  spans: readonly HarmonySpan[],
  step: (p: Pitch, dir: number, beat: number) => Pitch,
): { melody: MelodyNote[]; target: number } | null {
  const beats: MelodyNote[][] = s.map((p) => [note(p, Q)]);
  const chordAt = (b: number) => spans[Math.floor(b / 2)]?.chord;
  const foreign = (p: Pitch, b: number) => {
    const c = chordAt(b);
    return c !== undefined && !isChordTone(p, c);
  };
  const last = s.length - 1;
  const range = (from: number, to: number) =>
    shuffle(
      rng,
      Array.from({ length: to - from + 1 }, (_, i) => from + i),
    );
  const dirs = () => shuffle(rng, [1, -1]);
  let target = -1;
  let at = -1;

  const tryBeats = (bs: number[], f: (b: number) => boolean) => {
    for (const b of bs) if (f(b)) return true;
    return false;
  };
  const placed = (() => {
    switch (kind) {
      case 'passing': {
        const accented = rng.next() < 0.35;
        if (accented)
          return tryBeats(range(1, last), (b) => {
            const [a, c] = [s[b - 1] as Pitch, s[b] as Pitch];
            if (Math.abs(diff(a, c)) !== 2) return false;
            const x = step(a, Math.sign(diff(a, c)), b);
            if (!foreign(x, b)) return false;
            beats[b] = [note(x, E), note(c, E)];
            at = b;
            target = 0;
            return true;
          });
        return tryBeats(range(0, last - 1), (b) => {
          const [a, c] = [s[b] as Pitch, s[b + 1] as Pitch];
          if (Math.abs(diff(a, c)) !== 2) return false;
          const x = step(a, Math.sign(diff(a, c)), b);
          if (!foreign(x, b)) return false;
          beats[b] = [note(a, E), note(x, E)];
          at = b;
          target = 1;
          return true;
        });
      }
      case 'neighbor':
      case 'doubleNeighbor':
        return tryBeats(range(0, last - 1), (b) => {
          const a = s[b] as Pitch;
          const next = chordAt(b + 1);
          if (!next || !isChordTone(a, next)) return false;
          for (const d of dirs()) {
            const x = step(a, d, b);
            if (!foreign(x, b)) continue;
            if (kind === 'neighbor') beats[b] = [note(a, E), note(x, E)];
            else {
              const y = step(a, -d, b);
              if (!foreign(y, b)) continue;
              beats[b] = [note(a, E), note(x, S), note(y, S)];
            }
            beats[b + 1] = [note(a, Q)];
            at = b;
            target = 1;
            return true;
          }
          return false;
        });
      case 'appoggiatura':
        return tryBeats(range(1, last), (b) => {
          const [a, c] = [s[b - 1] as Pitch, s[b] as Pitch];
          for (const d of dirs()) {
            const x = step(c, d, b);
            if (!foreign(x, b) || Math.abs(diff(a, x)) < 2) continue;
            beats[b] = [note(x, E), note(c, E)];
            at = b;
            target = 0;
            return true;
          }
          return false;
        });
      case 'escape':
        return tryBeats(range(0, last - 1), (b) => {
          const [a, c] = [s[b] as Pitch, s[b + 1] as Pitch];
          for (const d of dirs()) {
            const x = step(a, d, b);
            if (!foreign(x, b) || diff(x, c) * d > -2) continue;
            beats[b] = [note(a, E), note(x, E)];
            at = b;
            target = 1;
            return true;
          }
          return false;
        });
      case 'incompleteNeighbor':
        return tryBeats(range(0, last - 1), (b) => {
          const [a, c] = [s[b] as Pitch, s[b + 1] as Pitch];
          for (const d of dirs()) {
            const x = step(c, d, b);
            if (!foreign(x, b) || Math.abs(diff(a, x)) < 2) continue;
            beats[b] = [note(a, E), note(x, E)];
            at = b;
            target = 1;
            return true;
          }
          return false;
        });
      case 'anticipation':
        return tryBeats(
          // The second beat of each chord but the last, so a new chord follows.
          range(0, Math.floor((last - 2) / 2)).map((k) => 2 * k + 1),
          (b) => {
            const [a, c] = [s[b] as Pitch, s[b + 1] as Pitch];
            if (Math.abs(diff(a, c)) !== 1 || !foreign(c, b)) return false;
            beats[b] = [note(a, E), note(c, E)];
            at = b;
            target = 1;
            return true;
          },
        );
      case 'suspension':
      case 'retardation':
        return tryBeats(
          range(1, Math.floor((last - 1) / 2)).map((k) => 2 * k),
          (b) => {
            const prep = s[b - 1] as Pitch;
            if (!foreign(prep, b)) return false;
            const r = step(prep, kind === 'suspension' ? -1 : 1, b);
            const chord = chordAt(b);
            if (!chord || !isChordTone(r, chord)) return false;
            beats[b - 1] = [note(prep, Q, true)];
            beats[b] = [note(prep, Q)];
            beats[b + 1] = [note(r, Q)];
            at = b;
            target = 0;
            return true;
          },
        );
    }
  })();
  if (!placed) return null;
  const index = beats.slice(0, at).reduce((n, b) => n + b.length, 0) + target;
  return { melody: beats.flat(), target: index };
}

/**
 * The bass stays at C2 or above, never leaps past an octave, and leaves room for at least two accompaniment notes
 * under the melody in every chord. `harmonyBass` prefers such a line; a melody it can't fit is built again.
 */
function bassFits(
  spans: readonly HarmonySpan[],
  bass: readonly MelodyNote[],
  melody: readonly MelodyNote[],
  key: KeyContext,
): boolean {
  const midis = bass.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []));
  if (midis.some((m) => m < 36)) return false;
  if (midis.slice(1).some((m, i) => Math.abs(m - (midis[i] ?? m)) > 12)) return false;
  return harmonySound(spans, 1, { bass, melody, key }).every((c) => c.midis.length >= 2);
}

/** No augmented or diminished melodic intervals, no leap past an octave, and within the range. */
function singable(notes: readonly MelodyNote[]): boolean {
  const ps = notes.flatMap((n) => (n.pitch ? [n.pitch] : []));
  if (ps.some((p) => pitchToMidi(p) < LOW || pitchToMidi(p) > HIGH)) return false;
  return ps.slice(1).every((p, i) => {
    const prev = ps[i] as Pitch;
    if (pitchToMidi(prev) === pitchToMidi(p)) return true;
    const iv = intervalBetween(prev, p);
    return iv.quality !== 'A' && iv.quality !== 'd' && iv.number <= 8;
  });
}

const kindOf = (r: NoteReading | undefined) => r?.kind;

/** The pieces of a question, read back from its data. */
function unpack(d: NctData) {
  const key = parseKeyId(d.key);
  const spans = parseHarmony(d.harmony, key);
  const melody = parseMelody(d.melody);
  const bass = parseMelody(d.bass);
  return { key, spans, melody, bass };
}

function build(rng: Rng, params: NctParams, kind: NctKind): NctData | null {
  const key = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
  const step = (spans: readonly HarmonySpan[]) => stepper(key, spans);
  if (kind === 'pedal') {
    const harmony = withLengths(pick(rng, PEDAL[key.mode]));
    const spans = parseHarmony(harmony, key);
    const s = skeleton(rng, spans);
    const melody = s.map((p) => note(p, Q));
    // The tonic held in the bass, near C3, tied through every chord.
    const tonic = [2, 3]
      .map((octave): Pitch => ({ ...key.tonic, octave }))
      .reduce((best, p) =>
        Math.abs(pitchToMidi(p) - 48) < Math.abs(pitchToMidi(best) - 48) ? p : best,
      );
    const pedalOn = (p: Pitch) =>
      spans.map((_, i) => note(p, { value: 'h', dots: 0 }, i < spans.length - 1));
    // An octave lower when the chords have no room for two notes between it and the melody.
    const roomy = (p: Pitch) =>
      harmonySound(spans, 1, { bass: pedalOn(p), melody, key }).every((c) => c.midis.length >= 2);
    const low = { ...tonic, octave: tonic.octave - 1 };
    const bass = pedalOn(roomy(tonic) || pitchToMidi(low) < 36 ? tonic : low);
    const readings = readMelody(bass, spans, key);
    const pedals = readings.flatMap((r, i) => (r.kind === 'pedal' ? [i] : []));
    if (pedals.length === 0 || !singable(melody)) return null;
    if (outerVoiceFaults(melody, bass, spans, key).length > 0) return null;
    if (readMelody(melody, spans, key).some((r) => r.kind !== 'chordTone')) return null;
    return {
      key: keyId(key),
      harmony,
      melody: formatMelody(melody),
      bass: formatMelody(bass),
      target: pick(rng, pedals),
      part: 'bass',
      answer: 'pedal',
    };
  }
  const harmony = withLengths(pick(rng, key.mode === 'major' ? MAJOR : MINOR));
  const spans = parseHarmony(harmony, key);
  const s = skeleton(rng, spans);
  const placed = placeFigure(rng, kind, s, spans, step(spans));
  if (!placed) return null;
  const { melody, target } = placed;
  if (!singable(melody)) return null;
  const readings = readMelody(melody, spans, key);
  const reading = readings[target];
  if (kindOf(reading) !== kind) return null;
  // Only the usual figures (book §10.9): 4–3, 7–6, 9–8.
  if (reading?.kind === 'suspension' && !SUSPENSION_FIGURES.includes(reading.figure ?? ''))
    return null;
  const others = readings.filter(
    (_, i) => i !== target && !(kind === 'doubleNeighbor' && i === target + 1),
  );
  if (others.some((r) => r.kind !== 'chordTone')) return null;
  // Low enough that the chords fit between bass and melody.
  const bass = harmonyBass(spans, { melody, key });
  if (outerVoiceFaults(melody, bass, spans, key).length > 0 || !bassFits(spans, bass, melody, key))
    return null;
  return {
    key: keyId(key),
    harmony,
    melody: formatMelody(melody),
    bass: formatMelody(bass),
    target,
    part: 'melody',
    answer: kind,
  };
}

/** Kinds a mode can ask from the tier's list. */
function kindsFor(params: NctParams, mode: Mode): NctKind[] {
  const from = mode === 'hear' ? HEARABLE : mode === 'write' ? WRITABLE : NCT_KINDS;
  const kinds = params.kinds.filter((k) => from.includes(k));
  return kinds.length > 0 ? kinds : [...from];
}

/** The melody's NCT labels (over the notes) and the chords' numerals (under the bass). */
function labelled(
  d: NctData,
  melodyNotes: readonly MelodyNote[],
  marks: { melody?: (CpMark | undefined)[]; bass?: (CpMark | undefined)[] },
  showLabels: boolean,
): CpStaffLine[] {
  const { key, spans, bass } = unpack(d);
  const readings = readMelody(melodyNotes, spans, key);
  const above = readings.map((r) =>
    showLabels && r.kind !== 'chordTone' && r.kind !== 'rest' && r.kind !== 'unexplained'
      ? r.kind === 'suspension' && r.figure
        ? r.figure
        : NCT_LABELS[r.kind]
      : undefined,
  );
  const bassReadings = readMelody(bass, spans, key);
  const bassAbove = bassReadings.map((r) =>
    showLabels && r.kind === 'pedal' ? NCT_LABELS.pedal : undefined,
  );
  // Each chord's numeral under the bass note that starts with it.
  const starts = onsets(bass);
  const below = starts.map((t) => {
    const label = spans.find((s) => s.start === t)?.label;
    return label ? prettyNumeral(label) : undefined;
  });
  return [
    melodyStaffLine('Melody', 'treble', melodyNotes, marks.melody ?? [], { above }),
    melodyStaffLine('Bass', 'bass', bass, marks.bass ?? [], { above: bassAbove, below }),
  ];
}

function notation(key: KeyContext, lines: CpStaffLine[]): Notation {
  return { clef: 'treble', keySignature: key, columns: [], lines };
}

function sound(d: NctData, melodyNotes: readonly MelodyNote[]): TimedSound {
  const { key, spans, bass } = unpack(d);
  return {
    notes: [
      ...harmonySound(spans, QUARTER_SECONDS, { bass, melody: melodyNotes, key }),
      ...melodySound(bass, QUARTER_SECONDS),
      ...melodySound(melodyNotes, QUARTER_SECONDS),
    ],
  };
}

const markAt = (i: number, mark: CpMark): (CpMark | undefined)[] => {
  const out: (CpMark | undefined)[] = [];
  out[i] = mark;
  return out;
};

function whereIs(d: NctData): string {
  const { melody, bass } = unpack(d);
  const notes = d.part === 'melody' ? melody : bass;
  return `${d.part === 'melody' ? 'in the melody' : 'in the bass'}, ${beatName(onsets(notes)[d.target] ?? 0)}`;
}

function generate(rng: Rng, params: NctParams, mode: Mode): Question<NctData> {
  const kinds = kindsFor(params, mode);
  for (let attempt = 0; attempt < 400; attempt++) {
    const kind = pick(rng, kinds);
    const data = build(rng, params, kind);
    if (!data) continue;
    // Read mode: now and then, mark a chord tone next to the NCT instead.
    if (mode === 'read' && params.chordTones && data.part === 'melody' && rng.next() < 0.25) {
      const { key, spans, melody } = unpack(data);
      const readings = readMelody(melody, spans, key);
      const near = [data.target - 1, data.target + 1].filter(
        (i) => readings[i]?.kind === 'chordTone',
      );
      if (near.length > 0) {
        data.target = pick(rng, near);
        data.answer = 'chordTone';
      }
    }
    return question(data, mode, params);
  }
  throw new Error(`Couldn't build a melody with ${kinds.join(', ')}`);
}

function question(data: NctData, mode: Mode, params: NctParams): Question<NctData> {
  const { key, melody } = unpack(data);
  const id = `nct-${data.answer}-${data.key}-${data.melody}-${data.part}${String(data.target)}-${mode}`;
  const base = { id, generator: nctGenerator.id, mode, data };
  if (mode === 'write') {
    const kind = data.answer as NctKind;
    const gap = melody.map((n, i) =>
      i === data.target
        ? { ...n, pitch: null }
        : i === data.target - 1
          ? { pitch: n.pitch, duration: n.duration }
          : n,
    );
    const lines = labelled(data, gap, {}, false);
    const melodyLine = lines[0] as CpStaffLine;
    melodyLine.notes = melodyLine.notes.map((n, i) =>
      i === data.target ? { pitch: null, duration: n.duration, cursor: true } : n,
    );
    return {
      ...base,
      prompt: {
        text: `Write ${nctArticle(kind)} in the gap (${beatName(onsets(melody)[data.target] ?? 0)}). The chords are under the bass.`,
        staff: notation(key, lines),
        timed: sound(data, gap),
      },
      input: {
        kind: 'staff',
        clef: 'treble',
        keySignature: key,
        given: [],
        maxColumns: 1,
        maxNotesPerColumn: 1,
      },
    };
  }
  const kinds = kindsFor(params, mode);
  const options = [
    ...NCT_KINDS.filter((k) => kinds.includes(k) || k === data.answer),
    ...(mode === 'read' && params.chordTones ? (['chordTone'] as const) : []),
  ].map((k) => ({ id: k, label: k === 'chordTone' ? 'Chord tone' : NCT_NAMES[k] }));
  if (mode === 'hear')
    return {
      ...base,
      prompt: {
        text: 'A melody over chords, with one non-chord tone. Which is it?',
        timed: sound(data, melody),
      },
      input: { kind: 'choice', options },
    };
  const marks =
    data.part === 'melody'
      ? { melody: markAt(data.target, 'selected') }
      : { bass: markAt(data.target, 'selected') };
  return {
    ...base,
    prompt: {
      text: `What is the marked note (${whereIs(data)})? The chords are written under the bass.`,
      staff: notation(key, labelled(data, melody, marks, false)),
      timed: sound(data, melody),
    },
    input: { kind: 'choice', options },
  };
}

const nameOf = (k: NctKind | 'chordTone') => (k === 'chordTone' ? 'Chord tone' : NCT_NAMES[k]);

/** Why the marked note is what it is: its shape, or the chord it belongs to. */
function explain(d: NctData): string {
  const { key, spans, melody, bass } = unpack(d);
  const notes = d.part === 'melody' ? melody : bass;
  const r = readMelody(notes, spans, key)[d.target];
  if (!r) return '';
  if (r.kind === 'chordTone') {
    const at = onsets(notes)[d.target] ?? 0;
    const span = spans.find((s) => at >= s.start && at < s.end);
    const chord = span
      ? ` of ${span.label} (${span.chord.tones.map(formatPitchName).join('–')})`
      : '';
    const p = notes[d.target]?.pitch;
    return `${p ? formatPitch(p) : 'It'} is a chord tone${chord}.`;
  }
  if (r.kind === 'pedal')
    return `The bass holds ${formatPitch(notes[d.target]?.pitch as Pitch)} through the chords; under this one it isn't a chord tone, so it's a pedal point.`;
  return describeReading(notes, d.target, r);
}

function checkChoice(q: Question<NctData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Non-chord tones don't take ${answer.kind} here`);
  const d = q.data;
  const { key, melody } = unpack(d);
  const correct = answer.id === d.answer;
  const marks =
    d.part === 'melody'
      ? { melody: markAt(d.target, 'correct') }
      : { bass: markAt(d.target, 'correct') };
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : `It's ${d.answer === 'chordTone' ? 'a chord tone' : nctArticle(d.answer)}. `}${explain(d)}`,
      answer: notation(key, labelled(d, melody, marks, true)),
      audio: [],
      timed: sound(d, melody),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: 'nct',
            expected: nameOf(d.answer),
            given: nameOf(answer.id as NctKind | 'chordTone'),
          },
        }),
  };
}

function checkWritten(q: Question<NctData>, answer: Answer): CheckResult {
  if (answer.kind !== 'staff') throw new Error(`Writing an NCT doesn't take ${answer.kind}`);
  const d = q.data;
  const kind = d.answer as NctKind;
  const { key, spans, melody } = unpack(d);
  const written = answer.columns[0]?.[0];
  const model = notation(key, labelled(d, melody, { melody: markAt(d.target, 'correct') }, true));
  if (!written)
    return {
      correct: false,
      feedback: {
        message: `Nothing was written. For example: ${describeReading(melody, d.target, readMelody(melody, spans, key)[d.target] as NoteReading)}`,
        answer: model,
        audio: [],
        timed: sound(d, melody),
      },
    };
  const theirs = melody.map((n, i) => (i === d.target ? { ...n, pitch: written } : n));
  const r = readMelody(theirs, spans, key)[d.target] as NoteReading;
  const correct = r.kind === kind;
  const got =
    r.kind === 'chordTone'
      ? 'a chord tone'
      : r.kind === 'unexplained'
        ? 'no NCT'
        : nctArticle(r.kind as NctKind);
  const yours = describeReading(theirs, d.target, r);
  const example = describeReading(
    melody,
    d.target,
    readMelody(melody, spans, key)[d.target] as NoteReading,
  );
  return {
    correct,
    feedback: {
      message: correct ? `Yes. ${yours}` : `That makes ${got}: ${yours} For example: ${example}`,
      answer: model,
      ...(correct
        ? {}
        : {
            given: notation(key, labelled(d, theirs, { melody: markAt(d.target, 'wrong') }, true)),
          }),
      audio: [],
      timed: sound(d, theirs),
    },
    ...(correct || r.kind === 'rest' || r.kind === 'unexplained'
      ? {}
      : {
          confusion: {
            topic: 'nct',
            expected: nameOf(kind),
            given: nameOf(r.kind),
          },
        }),
  };
}

function check(q: Question<NctData>, answer: Answer): CheckResult {
  return q.mode === 'write' ? checkWritten(q, answer) : checkChoice(q, answer);
}

function solve(q: Question<NctData>): Answer {
  if (q.mode === 'write') {
    const { melody } = unpack(q.data);
    return { kind: 'staff', columns: [[melody[q.data.target]?.pitch as Pitch]] };
  }
  return { kind: 'choice', id: q.data.answer };
}

export const nctGenerator: Generator<NctParams, NctData> = {
  id: 'nctMelody',
  modes: ['read', 'hear', 'write'],
  parse: (params) => parseWith(nctParamsSchema, params),
  generate,
  check,
  solve,
};
