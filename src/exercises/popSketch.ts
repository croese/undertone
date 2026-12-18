/**
 * Pop-form sketches (book ch. 12, M8b): the sections in `content/popSections.ts` put in a key and in order, with
 * their sound (a comping pattern, a root bass, the melody) and their timeline (sections, and the chords bar by
 * bar). Used by the form drill (`generators/popForm.ts`) and the lesson widget (`PopSketch`).
 *
 * A sketch is written as section ids in order: "evening-a evening-a evening-b evening-a". A blues can change a
 * bar for a common variant: `low-down-blues+quick` (IV in bar 2), `+turnaround` (V in bar 12).
 */
import { type CompPattern, POP_SECTION_DATA, type PopSectionData } from '../content/popSections';
import { C_MAJOR, formatKey, type KeyContext } from '../engine/key';
import type { CpStaffLine } from '../engine/counterpoint';
import {
  type MelodyNote,
  melodyClef,
  melodySound,
  melodyStaffLine,
  melodyTicks,
  moveToKey,
  parseMelody,
} from '../engine/melody';
import { onsets } from '../engine/nct';
import {
  barChords,
  classifyPopForm,
  isClosed,
  type PopForm,
  type PopSection,
  SECTION_NAMES,
} from '../engine/popForm';
import { pitchClass, pitchToMidi } from '../engine/pitch';
import { WHOLE } from '../engine/rhythm';
import type { TimedNote } from '../engine/rhythmPlayback';
import { parseRoman } from '../engine/roman';
import { barsText, type Timeline, type TimelineSpan } from '../engine/timeline';

/** 120 to the quarter. */
export const BEAT_SECONDS = 0.5;
const BAR = 4;

export interface SketchSection extends PopSection {
  id: string;
  melody: MelodyNote[];
  comp: CompPattern;
  sevenths: boolean;
  /** Where it starts, in beats. */
  start: number;
}

export interface Sketch {
  key: KeyContext;
  sections: SketchSection[];
  form: PopForm | null;
  length: number;
}

const VARIANTS: Record<string, (bars: string[], melody: string[]) => void> = {
  quick: (bars) => {
    bars[1] = 'IV';
  },
  turnaround: (bars, melody) => {
    bars[11] = 'V';
    melody[11] = 'B4/h r/h';
  },
};

/** A melody's notes split into bars of 4/4, as text. */
export function melodyBars(text: string): string[] {
  const bars: string[][] = [];
  let at = 0;
  for (const token of text.trim().split(/\s+/)) {
    const bar = Math.floor(at / WHOLE);
    (bars[bar] ??= []).push(token);
    at += melodyTicks(parseMelody(token));
  }
  return bars.map((b) => b.join(' '));
}

export function sectionData(id: string): PopSectionData {
  const d = POP_SECTION_DATA.find((s) => s.id === id);
  if (!d) throw new Error(`Unknown pop section "${id}"`);
  return d;
}

/** Shown names: "Verse 1", "Verse 2"; "A", "B (bridge)"; the blues' choruses numbered. */
function names(kinds: readonly PopSection['kind'][]): string[] {
  const count = new Map<string, number>();
  const total = (k: string) => kinds.filter((x) => x === k).length;
  return kinds.map((k) => {
    const n = (count.get(k) ?? 0) + 1;
    count.set(k, n);
    if (k === 'a' || k === 'c') return SECTION_NAMES[k];
    if (k === 'b') return 'B (bridge)';
    return total(k) > 1 && k !== 'prechorus' && k !== 'bridge'
      ? `${SECTION_NAMES[k]} ${String(n)}`
      : SECTION_NAMES[k];
  });
}

/** The sections, in `k`. */
export function buildSketch(text: string, k: KeyContext): Sketch {
  const ids = text.trim().split(/\s+/);
  const kinds = ids.map((full) => sectionData(full.split('+')[0] as string).kind);
  const shown = names(kinds);
  let start = 0;
  const sections = ids.map((full, i): SketchSection => {
    const [id = '', ...variants] = full.split('+');
    const d = sectionData(id);
    const bars = d.bars.split(' ');
    const melodyText = melodyBars(d.melody);
    for (const v of variants) {
      const change = VARIANTS[v];
      if (!change) throw new Error(`Unknown variant "${v}"`);
      change(bars, melodyText);
    }
    const section: SketchSection = {
      id: full,
      kind: d.kind,
      name: shown[i] as string,
      bars,
      melody: moveToKey(parseMelody(melodyText.join(' ')), C_MAJOR, k),
      comp: d.comp,
      sevenths: !!d.sevenths,
      start,
    };
    start += bars.length * BAR;
    return section;
  });
  // In the sharpest keys the tunes climb past B5: the whole melody goes down an octave.
  const top = Math.max(
    ...sections.flatMap((s) => s.melody.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []))),
  );
  if (top > 83)
    for (const s of sections)
      s.melody = s.melody.map((n) =>
        n.pitch ? { ...n, pitch: { ...n.pitch, octave: n.pitch.octave - 1 } } : n,
      );
  return { key: k, sections, form: classifyPopForm(sections), length: start };
}

/** A section's chords, each with when it starts and how long it lasts, in beats from the section's start. */
function chordsOf(
  s: Pick<SketchSection, 'bars'>,
): { numeral: string; at: number; beats: number }[] {
  return s.bars.flatMap((bar, b) => {
    const chords = barChords(bar);
    const each = BAR / chords.length;
    return chords.map((numeral, i) => ({ numeral, at: b * BAR + i * each, beats: each }));
  });
}

/** The lowest MIDI note of pitch class `pc` at or above `floor`. */
const above = (pc: number, floor: number) => floor + ((((pc - floor) % 12) + 12) % 12);

/** When the comping chord sounds within a chord's beats: [offset, length] in beats. */
function hits(pattern: CompPattern, beats: number): [number, number][] {
  const every = (step: number, length: number, from = 0) =>
    Array.from({ length: Math.floor((beats - from) / step + 1e-9) }, (_, i): [number, number] => [
      from + i * step,
      length,
    ]);
  switch (pattern) {
    case 'wholes':
      return [[0, beats]];
    case 'halves':
      return every(2, 1.9);
    case 'quarters':
      return every(1, 0.8);
    case 'offbeats':
      return [[0, 0.9], ...every(1, 0.4, 0.5)];
    case 'shuffle':
      // Long–short swing eighths: on the beat and on the last third of it.
      return [...every(1, 0.6), ...every(1, 0.25, 2 / 3)].sort((a, b) => a[0] - b[0]);
  }
}

/** One section's sound, from `offset` seconds: comping chords, the bass on beats 1 and 3, the melody. */
function sectionSound(s: SketchSection, k: KeyContext, offset: number): TimedNote[] {
  const notes: TimedNote[] = [];
  for (const c of chordsOf(s)) {
    const chord = parseRoman(c.numeral.replace(/7$/, ''), k);
    if (!chord) throw new Error(`Not a numeral in ${formatKey(k)}: ${c.numeral}`);
    const pcs = chord.tones.map((t) => pitchClass(t));
    if (s.sevenths || /7$/.test(c.numeral)) pcs.push((pitchClass(chord.root) + 10) % 12);
    const comp = pcs.map((pc) => above(pc, 52)).sort((a, b) => a - b);
    const root = above(pitchClass(chord.root), 40);
    const t0 = offset + (s.start + c.at) * BEAT_SECONDS;
    for (const [at, length] of hits(s.comp, c.beats))
      notes.push({ midis: comp, start: t0 + at * BEAT_SECONDS, length: length * BEAT_SECONDS });
    for (let at = 0; at < c.beats; at += 2)
      notes.push({
        midis: [root],
        start: t0 + at * BEAT_SECONDS,
        length: Math.min(2, c.beats - at) * BEAT_SECONDS * 0.95,
      });
  }
  notes.push(...melodySound(s.melody, BEAT_SECONDS, offset + s.start * BEAT_SECONDS));
  return notes;
}

/** The sketch's sound, or only the sections given (by index), played from 0. */
export function sketchSound(sketch: Sketch, only?: readonly number[]): TimedNote[] {
  const chosen = only ?? sketch.sections.map((_, i) => i);
  const first = Math.min(...chosen.map((i) => sketch.sections[i]?.start ?? 0));
  return chosen.flatMap((i) => {
    const s = sketch.sections[i];
    return s ? sectionSound(s, sketch.key, -first * BEAT_SECONDS) : [];
  });
}

/** A chord as shown on the timeline: its numeral, and its symbol in the key ("vi", "Am"). */
export function chordSymbol(numeral: string, k: KeyContext, sevenths: boolean): string {
  const chord = parseRoman(numeral.replace(/7$/, ''), k);
  if (!chord) return numeral;
  return sevenths || /7$/.test(numeral) ? `${chord.symbol}7` : chord.symbol;
}

/** A section's melody as a staff line, each chord's symbol over the note it starts on (a lead sheet). */
export function sectionLine(s: SketchSection, k: KeyContext, name = s.name): CpStaffLine {
  const starts = onsets(s.melody);
  const above = s.melody.map((_, i) => {
    const at = starts[i] ?? 0;
    const chords = barChords(s.bars[Math.floor(at / WHOLE)] ?? '');
    const j = (at % WHOLE) / (WHOLE / chords.length);
    const numeral = Number.isInteger(j) ? chords[j] : undefined;
    return numeral ? chordSymbol(numeral, k, s.sevenths) : undefined;
  });
  return melodyStaffLine(name, melodyClef(s.melody), s.melody, [], { above });
}

export interface SketchTimelineOptions {
  /** Section names ("Verse 1"); otherwise numbers ("1", "2"), for questions about the form. */
  names?: boolean;
  /** The chords row. */
  chords?: boolean;
  /** Only these sections (by index), from 0. */
  only?: readonly number[];
  /** Say whether each named section is open or closed. Never in a prompt: it's an answer (PR 21 review). */
  openClosed?: boolean;
}

/** Sections (and chords, bar by bar) on a timeline. */
export function sketchTimeline(sketch: Sketch, opts: SketchTimelineOptions = {}): Timeline {
  const chosen = opts.only ?? sketch.sections.map((_, i) => i);
  const parts = chosen.flatMap((i) => (sketch.sections[i] ? [sketch.sections[i]] : []));
  const first = Math.min(...parts.map((s) => s.start));
  const beatsPerBar = BAR;
  const sectionSpans: TimelineSpan[] = parts.map((s, i) => {
    const span = { start: s.start - first, end: s.start - first + s.bars.length * BAR };
    const label = opts.names === false ? String(i + 1) : s.name;
    const how = isClosed(s, sketch.key) ? 'closed' : 'open';
    return {
      ...span,
      label,
      detail:
        opts.names === false
          ? `Section ${label}, ${barsText({ beatsPerBar }, span)}`
          : `${s.name}, ${barsText({ beatsPerBar }, span)}${opts.openClosed === false ? '' : `, ${how}`}`,
    };
  });
  const rows = [{ name: 'Sections', spans: sectionSpans }];
  if (opts.chords !== false)
    rows.push({
      name: 'Chords',
      spans: parts.flatMap((s) =>
        chordsOf(s).map((c) => ({
          start: s.start - first + c.at,
          end: s.start - first + c.at + c.beats,
          label: c.numeral,
          detail: `${c.numeral} (${chordSymbol(c.numeral, sketch.key, s.sevenths)})`,
        })),
      ),
    });
  const length = parts.reduce((a, s) => a + s.bars.length * BAR, 0);
  return { rows, length, beatsPerBar, secondsPerBeat: BEAT_SECONDS };
}

/** Sketches for each form, as section ids (the drill picks one and a key). */
export const SKETCHES: Record<PopForm, readonly string[]> = {
  verseChorusContrasting: [
    'night-drive-verse night-drive-prechorus night-drive-chorus night-drive-verse night-drive-prechorus night-drive-chorus',
    'night-drive-verse night-drive-chorus night-drive-verse night-drive-chorus night-drive-bridge night-drive-chorus',
  ],
  verseChorusSimple: [
    'same-four-verse same-four-chorus same-four-verse same-four-chorus',
    'porch-light-verse porch-light-chorus porch-light-verse porch-light-chorus',
  ],
  aaba: ['evening-a evening-a evening-b evening-a', 'harbor-a harbor-a harbor-b harbor-a'],
  abac: [
    'open-road-a open-road-b open-road-a open-road-c',
    'skyline-a skyline-b skyline-a skyline-c',
  ],
  twelveBarBlues: [
    'low-down-blues low-down-blues',
    'low-down-blues+quick low-down-blues+quick',
    'low-down-blues+turnaround low-down-blues',
  ],
};

export const sketchMidis = (sketch: Sketch) =>
  sketch.sections.flatMap((s) => s.melody.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : [])));
