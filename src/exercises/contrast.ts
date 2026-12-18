/**
 * Contrast between sections (book ch. 15, M8c; DECISIONS "M8c decisions"): an original tune (the first four bars of
 * a section in `content/popSections.ts`) played as sections that differ in the book's elements of music (§15.1):
 * harmony (major or minor), rhythm (the accompaniment's most common value), timbre (piano or a synth lead),
 * texture (the melody over chords and bass, or over the bass alone), articulation, dynamics and register. Melody is
 * the one element left out: a new tune changes everything at once.
 *
 * Used by the contrast drill (`generators/contrast.ts`) and the lesson widget (`ContrastExample`).
 */
import { POP_SECTION_DATA, type PopSectionData } from '../content/popSections';
import { C_MAJOR, degreeOfLetter, formatKey, type KeyContext } from '../engine/key';
import { type MelodyNote, melodySound, moveToKey, parseMelody } from '../engine/melody';
import { onsets } from '../engine/nct';
import { barChords } from '../engine/popForm';
import { WHOLE } from '../engine/rhythm';
import type { TimedNote } from '../engine/rhythmPlayback';
import { ACCOMPANIMENTS } from '../engine/texture';
import type { Timeline, TimelineSpan } from '../engine/timeline';
import { melodyBars } from './popSketch';
import { chordSpans, type ChordSpan, partsSound, realize } from './textures';

export const ELEMENTS = [
  'harmony',
  'rhythm',
  'timbre',
  'texture',
  'articulation',
  'dynamics',
  'register',
] as const;
export type Element = (typeof ELEMENTS)[number];

export const ELEMENT_NAMES: Record<Element, string> = {
  harmony: 'Harmony',
  rhythm: 'Rhythm',
  timbre: 'Timbre',
  texture: 'Texture',
  articulation: 'Articulation',
  dynamics: 'Dynamics',
  register: 'Register',
};

/** What each element can be, in the order the drill flips between the first two. */
export const ELEMENT_VALUES = {
  harmony: ['major', 'minor'],
  rhythm: ['quarters', 'eighths'],
  timbre: ['piano', 'synth'],
  texture: ['full', 'thin'],
  articulation: ['legato', 'staccato'],
  dynamics: ['soft', 'loud', 'medium'],
  register: ['middle', 'high'],
} as const;

export type SectionSettings = { [E in Element]: (typeof ELEMENT_VALUES)[E][number] };

export const DEFAULT_SETTINGS: SectionSettings = {
  harmony: 'major',
  rhythm: 'quarters',
  timbre: 'piano',
  texture: 'full',
  articulation: 'legato',
  dynamics: 'medium',
  register: 'middle',
};

/** How each value is said. */
const VALUE_WORDS: Record<string, string> = {
  major: 'major',
  minor: 'minor',
  // The accompaniment, not the chords: with a thin texture there are none, and the bass still moves.
  quarters: 'accompaniment in quarter notes',
  eighths: 'accompaniment in eighth notes',
  piano: 'melody on the piano',
  synth: 'melody on a synth',
  full: 'melody, chords and bass',
  thin: 'melody and bass only',
  legato: 'legato (smooth, connected)',
  staccato: 'staccato (short, detached)',
  soft: 'soft',
  medium: 'moderately loud',
  loud: 'loud',
  middle: 'middle register',
  high: 'an octave higher',
};

export function valueWords(element: Element, s: SectionSettings, k?: KeyContext): string {
  if (element === 'harmony' && k) return formatKey({ ...k, mode: s.harmony });
  return VALUE_WORDS[s[element]] ?? s[element];
}

/** The settings with one element changed: to its other value (dynamics: soft and loud swap; medium goes loud). */
export function flip(s: SectionSettings, element: Element): SectionSettings {
  const values = ELEMENT_VALUES[element] as readonly string[];
  const now: string = s[element];
  const next = now === values[0] ? values[1] : values[0];
  return { ...s, [element]: next };
}

/** Tunes the drill and lessons use: sections with a melody over major triads. */
export const CONTRAST_TUNES: readonly string[] = POP_SECTION_DATA.filter(
  (d) => !d.sevenths && d.kind !== 'blues',
).map((d) => d.id);

export const BARS = 4;
export const CONTRAST_BPM = 96;

/** Major numerals in the parallel minor: I → i, ii → ii°, iii → III, IV → iv, V → V, vi → VI. */
const IN_MINOR: Record<string, string> = {
  I: 'i',
  ii: 'ii°',
  iii: 'III',
  IV: 'iv',
  V: 'V',
  vi: 'VI',
  'vii°': 'vii°',
};

export const minorBars = (bars: string) =>
  bars
    .split(' ')
    .map((bar) =>
      barChords(bar)
        .map((n) => IN_MINOR[n] ?? n)
        .join('-'),
    )
    .join(' ');

/**
 * The melody in the parallel minor: 3̂ and 6̂ lowered, and 7̂ too unless it sounds over V (the leading tone stays
 * there, as in harmonic minor).
 */
function minorMelody(
  notes: readonly MelodyNote[],
  k: KeyContext,
  spans: readonly ChordSpan[],
): MelodyNote[] {
  const starts = onsets(notes);
  return notes.map((n, i) => {
    if (!n.pitch) return n;
    const degree = degreeOfLetter(k, n.pitch.letter);
    const step = Math.floor(((starts[i] ?? 0) / WHOLE) * 16);
    const chord = spans.find((s) => step >= s.start && step < s.end);
    const overV = chord?.numeral === 'V';
    const lower = degree === 3 || degree === 6 || (degree === 7 && !overV);
    return lower ? { ...n, pitch: { ...n.pitch, accidental: n.pitch.accidental - 1 } } : n;
  });
}

export interface ContrastTune {
  data: PopSectionData;
  key: KeyContext;
  bars: string;
  melody: MelodyNote[];
}

/** The first four bars of a section, in a major key. */
export function contrastTune(id: string, k: KeyContext): ContrastTune {
  const data = POP_SECTION_DATA.find((d) => d.id === id);
  if (!data) throw new Error(`Unknown tune "${id}"`);
  const bars = data.bars.split(' ').slice(0, BARS).join(' ');
  const melody = moveToKey(
    parseMelody(melodyBars(data.melody).slice(0, BARS).join(' ')),
    C_MAJOR,
    k,
  );
  return { data, key: k, bars, melody };
}

const VELOCITY = { soft: 42, medium: 74, loud: 112 } as const;

export interface SectionSound {
  key: KeyContext;
  spans: ChordSpan[];
  melody: MelodyNote[];
  notes: TimedNote[];
}

/** One section with the given settings, from `offset` seconds. */
export function sectionSound(
  tune: ContrastTune,
  s: SectionSettings,
  offset = 0,
  bpm = CONTRAST_BPM,
): SectionSound {
  const minor = s.harmony === 'minor';
  const key: KeyContext = minor ? { ...tune.key, mode: 'minor' } : tune.key;
  const spans = chordSpans(minor ? minorBars(tune.bars) : tune.bars, key);
  const melody = minor ? minorMelody(tune.melody, tune.key, spans) : tune.melody;
  const pattern = ACCOMPANIMENTS[s.rhythm === 'eighths' ? 'eighths' : 'quarters'];
  // Bass on every chord stroke, so the rhythm's value is the same in every part; no drums.
  const parts = realize(
    {
      ...pattern,
      parts: pattern.parts
        .filter((p) => p.role === 'chord')
        .flatMap((p) => [p, { ...p, role: 'bass' as const }]),
    },
    spans,
    s.texture === 'thin' ? ['chord'] : [],
  );
  const velocity = VELOCITY[s.dynamics];
  const hold = s.articulation === 'staccato' ? 0.35 : 1;
  const shift = s.register === 'high' ? 12 : 0;
  const quarter = 60 / bpm;
  const accompaniment = partsSound(parts, bpm, {
    velocity: Math.round(velocity * 0.8),
    hold: s.articulation === 'staccato' ? 0.35 : 0.98,
    shift,
    offset,
  });
  const tune_ = melodySound(melody, quarter, offset).map((n): TimedNote => ({
    ...n,
    midis: n.midis.map((m) => m + shift),
    length: n.length * hold,
    velocity,
    ...(s.timbre === 'synth' ? { voice: 'lead' as const } : {}),
  }));
  return { key, spans, melody, notes: [...accompaniment, ...tune_] };
}

/** Seconds a section lasts. */
export const sectionSeconds = (bpm = CONTRAST_BPM) => BARS * 4 * (60 / bpm);

/** A short pause between sections, so the change is heard as a new section. */
export const GAP_BEATS = 1;

/** The sections one after another, named, on a timeline that says what each is like. */
export function contrastPlayback(
  tune: ContrastTune,
  sections: readonly { name: string; settings: SectionSettings }[],
  { reveal = true, bpm = CONTRAST_BPM }: { reveal?: boolean; bpm?: number } = {},
): { notes: TimedNote[]; timeline: Timeline } {
  const quarter = 60 / bpm;
  const length = BARS * 4 + GAP_BEATS;
  const notes: TimedNote[] = [];
  const spans: TimelineSpan[] = sections.map((sec, i) => {
    const start = i * length;
    notes.push(...sectionSound(tune, sec.settings, start * quarter, bpm).notes);
    return {
      start,
      end: start + BARS * 4,
      label: sec.name,
      ...(reveal
        ? { detail: `${sec.name}: ${describe(sec.settings, tune.key)}` }
        : { detail: sec.name }),
    };
  });
  return {
    notes,
    timeline: {
      rows: [{ name: 'Sections', spans }],
      length: sections.length * length - GAP_BEATS,
      beatsPerBar: 4,
      secondsPerBeat: quarter,
    },
  };
}

/**
 * Some elements' settings in words, all of them by default: "C major; accompaniment in quarter notes; melody on
 * the piano; …". Semicolons, since some values have commas ("melody, chords and bass").
 */
export function describe(
  s: SectionSettings,
  k: KeyContext,
  elements: readonly Element[] = ELEMENTS,
): string {
  return elements.map((e) => valueWords(e, s, k)).join('; ');
}

/** Which elements differ between two sections. */
export const changedElements = (a: SectionSettings, b: SectionSettings): Element[] =>
  ELEMENTS.filter((e) => a[e] !== b[e]);

/** Settings from text, for lessons: "minor, eighths, loud" sets those values, the rest default. */
export function parseSettings(
  text: string,
  base: SectionSettings = DEFAULT_SETTINGS,
): SectionSettings {
  const out = { ...base } as Record<Element, string>;
  for (const word of text
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)) {
    const element = ELEMENTS.find((e) => (ELEMENT_VALUES[e] as readonly string[]).includes(word));
    if (!element) throw new Error(`Not a setting: "${word}"`);
    out[element] = word;
  }
  return out as SectionSettings;
}

/** "A: soft; B: minor, loud" → named sections, each starting from the one before. */
export function parseSections(text: string): { name: string; settings: SectionSettings }[] {
  let last: SectionSettings = DEFAULT_SETTINGS;
  return text
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const [name = '', settings = ''] = part.split(':').map((x) => x.trim());
      last = parseSettings(settings, last);
      return { name, settings: last };
    });
}
