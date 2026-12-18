/**
 * Accompaniment textures (book ch. 14, M8c; DECISIONS "M8c decisions"): the patterns the book names, as data.
 * Each is a bar or two of sixteenth steps in 4/4, with parts:
 * - `bass`: the chord's root (or the notes `order` picks from root and fifth), on its onsets;
 * - `chord`: the upper chord tones together, a block chord;
 * - `broken`: one chord tone at a time, `order` picking it from a voicing (Alberti bass, arpeggios);
 * - drums: kick, side stick, snare, hi-hat, clave, struck at their General MIDI notes.
 * A note lasts until the part's next onset unless the part gives a `length` (staccato offbeats).
 *
 * Onsets come from the book's descriptions: "1 (2) &" is beat 1 and the "and" of 2 (§14.4.1); the "Barbara Ann"
 * rhythm counts "1 2 3 (4) & (1) & (2) & 3" over two bars (§14.4.2); 3+3+2 groups sixteenths or eighths
 * (§14.6.1); the 3–2 son clave is 3+3+2 in eighths, then beats 2 and 3 (§14.6); the reggaeton beat is a kick on
 * every beat and a snare between, the two together the habanera rhythm (§14.6.1.1). Tempos are typical of each style; the drills use them.
 */

/** General MIDI drum notes (channel 10). */
export const DRUM_NOTES = { kick: 36, stick: 37, snare: 38, hat: 42, clave: 75 } as const;
export type Drum = keyof typeof DRUM_NOTES;
export const DRUMS = Object.keys(DRUM_NOTES) as Drum[];

export const DRUM_NAMES: Record<Drum, string> = {
  kick: 'Kick drum',
  stick: 'Side stick',
  snare: 'Snare drum',
  hat: 'Hi-hat',
  clave: 'Clave',
};

export const STEPS_PER_BAR = 16;

/** Groups of steps laid end to end, from `from`: 3+3+2 → [0, 3, 6]. */
export function groupOnsets(groups: readonly number[], from = 0): number[] {
  const out: number[] = [];
  let at = from;
  for (const g of groups) {
    out.push(at);
    at += g;
  }
  return out;
}

/** Every `step` steps from `from` up to `steps`. */
export const every = (step: number, steps: number, from = 0): number[] =>
  Array.from({ length: Math.ceil((steps - from) / step) }, (_, i) => from + i * step);

export type PitchedRole = 'bass' | 'chord' | 'broken';

export interface PatternPart {
  role: PitchedRole | Drum;
  onsets: readonly number[];
  /**
   * `broken`: which tone of the voicing sounds at each onset, cycling (Alberti: low, high, middle, high = 0 2 1
   * 2). `bass`: 0 the root, 1 the fifth (a polka's oom-pah), 2 the third (the chorale's bass on the off-beats).
   */
  order?: readonly number[];
  /** Each note's written length in steps; otherwise until the part's next onset. */
  length?: number;
  /**
   * How long each note sounds, in steps, if shorter than written: a detached chord is still written as a quarter
   * or an eighth note.
   */
  play?: number;
}

/**
 * How a broken part voices the chord: `close`, root, third and fifth above C3 (Alberti bass); `open`, the root low
 * and the chord spread up to a twelfth above it (arpeggios: root, fifth, octave, tenth, twelfth).
 */
export type BrokenVoicing = 'close' | 'open';

export const ACCOMPANIMENT_IDS = [
  'chorale',
  'arpeggios',
  'alberti',
  'quarters',
  'eighths',
  'oneTwoAnd',
  'barbaraAnn',
  'afterbeats',
  'polka',
  'reggae',
  'threeThreeTwo',
  'sonClave',
  'reggaeton',
  'threes4Twos2',
  'threes8Twos4',
  'threeThreeFour',
] as const;
export type AccompanimentId = (typeof ACCOMPANIMENT_IDS)[number];

export type AccompanimentFamily = 'piano' | 'block' | 'offbeat' | 'groove';

export interface Accompaniment {
  id: AccompanimentId;
  /** The name the drills answer with. */
  name: string;
  family: AccompanimentFamily;
  /** The book's section. */
  section: string;
  /** Steps in one cycle: 16 (a bar) or 32 (two). */
  steps: number;
  /** Quarter notes a minute. */
  bpm: number;
  parts: readonly PatternPart[];
  voicing?: BrokenVoicing;
  /**
   * The chorale texture: a chord for every melody note, over a harmony that changes every half bar
   * (`TextureProgression.chorale`), so the chord part has the melody's rhythm and the top
   * voice is the melody (§14.2).
   */
  homorhythmic?: boolean;
  /** How to hear or see it, for the drills' explanations. */
  hint: string;
}

const HATS = { role: 'hat', onsets: every(2, 16) } as const;
const BACKBEAT = { role: 'snare', onsets: [4, 12] } as const;

export const ACCOMPANIMENTS: Record<AccompanimentId, Accompaniment> = {
  chorale: {
    id: 'chorale',
    name: 'Chorale texture',
    family: 'piano',
    section: '14.2',
    steps: 16,
    bpm: 76,
    homorhythmic: true,
    parts: [
      { role: 'chord', onsets: every(4, 16) },
      { role: 'bass', onsets: every(4, 16), order: [0, 2] },
    ],
    hint: 'A chord for every melody note: all the parts move together, in the same rhythm (homorhythm).',
  },
  arpeggios: {
    id: 'arpeggios',
    name: 'Arpeggios',
    family: 'piano',
    section: '14.3.1',
    steps: 16,
    bpm: 72,
    voicing: 'open',
    parts: [{ role: 'broken', onsets: every(2, 16), order: [0, 1, 2, 3, 4, 3, 2, 1] }],
    hint: 'The chord broken into one line, rising and falling from the bass note to a twelfth above it (an octave and a fifth).',
  },
  alberti: {
    id: 'alberti',
    name: 'Alberti bass',
    family: 'piano',
    section: '14.3.2',
    steps: 16,
    bpm: 120,
    voicing: 'close',
    parts: [{ role: 'broken', onsets: every(2, 16), order: [0, 2, 1, 2] }],
    hint: 'A broken chord in the order low, high, middle, high, over and over.',
  },
  quarters: {
    id: 'quarters',
    name: 'Repeated quarter-note chords',
    family: 'block',
    section: '14.4.4',
    steps: 16,
    bpm: 88,
    parts: [
      { role: 'chord', onsets: every(4, 16), play: 3 },
      { role: 'bass', onsets: [0, 8] },
    ],
    hint: 'The same block chord struck on every beat.',
  },
  eighths: {
    id: 'eighths',
    name: 'Repeated eighth-note chords',
    family: 'block',
    section: '14.4.3',
    steps: 16,
    bpm: 112,
    parts: [
      { role: 'chord', onsets: every(2, 16), length: 2 },
      { role: 'bass', onsets: every(2, 16), length: 2 },
      { role: 'kick', onsets: [0, 8] },
      BACKBEAT,
    ],
    hint: 'Block chords on every eighth note, a steady drive: two to a beat.',
  },
  oneTwoAnd: {
    id: 'oneTwoAnd',
    name: 'The “1 (2) &” rhythm',
    family: 'block',
    section: '14.4.1',
    steps: 16,
    bpm: 72,
    parts: [
      { role: 'chord', onsets: [0, 6] },
      { role: 'bass', onsets: [0, 6] },
      { role: 'kick', onsets: [0, 6] },
      BACKBEAT,
    ],
    hint: 'Two chords a bar: on beat 1, then on the “and” of 2, held through beats 3 and 4.',
  },
  barbaraAnn: {
    id: 'barbaraAnn',
    name: 'The “Barbara Ann” rhythm',
    family: 'block',
    section: '14.4.2',
    steps: 32,
    bpm: 132,
    parts: [
      { role: 'chord', onsets: [0, 4, 8, 14, 18, 22, 24], play: 3 },
      { role: 'bass', onsets: [0, 4, 8, 14, 18, 22, 24], play: 3 },
      { role: 'kick', onsets: [0, 16] },
      { role: 'snare', onsets: [4, 12, 20, 28] },
    ],
    hint: 'Over two bars: 1, 2, 3, the “and” of 4, the “and” of 1, the “and” of 2, 3.',
  },
  afterbeats: {
    id: 'afterbeats',
    name: 'Afterbeats',
    family: 'offbeat',
    section: '14.5.1',
    steps: 16,
    bpm: 120,
    parts: [
      { role: 'bass', onsets: [0, 8] },
      { role: 'chord', onsets: [2, 4, 6, 10, 12, 14], length: 2 },
    ],
    hint: 'The bass on the downbeat, then repeated chords after it, filling the rest of the half bar.',
  },
  polka: {
    id: 'polka',
    name: 'Polka offbeats',
    family: 'offbeat',
    section: '14.5.2.1',
    steps: 16,
    bpm: 112,
    parts: [
      { role: 'bass', onsets: every(4, 16), order: [0, 1], length: 2 },
      { role: 'chord', onsets: every(4, 16, 2), length: 2, play: 1 },
    ],
    hint: 'Oom-pah: the bass on every beat, root then fifth, the chords on every “and” between.',
  },
  reggae: {
    id: 'reggae',
    name: 'Reggae offbeats',
    family: 'offbeat',
    section: '14.5.2.2',
    steps: 16,
    bpm: 76,
    parts: [
      { role: 'chord', onsets: every(4, 16, 2), length: 2, play: 1 },
      { role: 'bass', onsets: [0, 3, 8, 11], length: 3 },
      { role: 'kick', onsets: [8] },
      { role: 'stick', onsets: [8] },
      HATS,
    ],
    hint: 'Short chords on the offbeats only, never on the beat; laid back, with the drums landing on beat 3.',
  },
  threeThreeTwo: {
    id: 'threeThreeTwo',
    name: '3+3+2',
    family: 'groove',
    section: '14.6.1',
    steps: 16,
    bpm: 96,
    parts: [
      { role: 'chord', onsets: [...groupOnsets([3, 3, 2]), ...groupOnsets([3, 3, 2], 8)] },
      { role: 'bass', onsets: [...groupOnsets([3, 3, 2]), ...groupOnsets([3, 3, 2], 8)] },
      { role: 'kick', onsets: [...groupOnsets([3, 3, 2]), ...groupOnsets([3, 3, 2], 8)] },
      BACKBEAT,
      HATS,
    ],
    hint: 'Eight sixteenths grouped 3+3+2, twice a bar: long, long, short.',
  },
  sonClave: {
    id: 'sonClave',
    name: 'The 3–2 son clave',
    family: 'groove',
    section: '14.6',
    steps: 32,
    bpm: 100,
    parts: [
      { role: 'clave', onsets: [...groupOnsets([6, 6, 4]), 20, 24] },
      { role: 'chord', onsets: [0, 16] },
      { role: 'bass', onsets: [0, 12, 16, 28] },
    ],
    hint: 'Two bars on the clave: three strokes (3+3+2 in eighths), then two, on beats 2 and 3.',
  },
  reggaeton: {
    id: 'reggaeton',
    name: 'The reggaeton beat',
    family: 'groove',
    section: '14.6.1.1',
    steps: 16,
    bpm: 92,
    parts: [
      { role: 'kick', onsets: every(4, 16) },
      { role: 'snare', onsets: [3, 6, 11, 14] },
      { role: 'chord', onsets: [0, 8] },
      { role: 'bass', onsets: [0, 3, 6, 8, 11, 14], length: 2 },
    ],
    hint: 'A kick on every beat, the snare between the beats; together, twice a bar, they play the habanera rhythm: 3+3+2 with an extra stroke on the beat.',
  },
  threes4Twos2: {
    id: 'threes4Twos2',
    name: '3+3+3+3+2+2',
    family: 'groove',
    section: '14.6.2',
    steps: 16,
    bpm: 104,
    parts: [
      { role: 'chord', onsets: groupOnsets([3, 3, 3, 3, 2, 2]) },
      { role: 'bass', onsets: groupOnsets([3, 3, 3, 3, 2, 2]) },
      { role: 'kick', onsets: groupOnsets([3, 3, 3, 3, 2, 2]) },
      BACKBEAT,
    ],
    hint: 'A bar of sixteenths in four groups of three, then two of two: 3+3+2 with each number doubled.',
  },
  threes8Twos4: {
    id: 'threes8Twos4',
    name: '8 groups of 3 + 4 groups of 2',
    family: 'groove',
    section: '14.6.3',
    steps: 32,
    bpm: 116,
    parts: [
      { role: 'chord', onsets: groupOnsets([3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2]) },
      { role: 'bass', onsets: groupOnsets([3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2]) },
      { role: 'snare', onsets: [4, 12, 20, 28] },
    ],
    hint: 'Over two bars of sixteenths: eight groups of three, then four of two, catching up with the beat.',
  },
  threeThreeFour: {
    id: 'threeThreeFour',
    name: '3+3+4+3+3',
    family: 'groove',
    section: '14.6',
    steps: 16,
    bpm: 128,
    parts: [
      { role: 'chord', onsets: groupOnsets([3, 3, 4, 3, 3]) },
      { role: 'bass', onsets: groupOnsets([3, 3, 4, 3, 3]) },
      { role: 'kick', onsets: every(4, 16) },
      HATS,
    ],
    hint: 'A bar of sixteenths grouped 3+3+4+3+3: two threes either side of a four.',
  },
};

/** A pattern's cycle as rows of sixteenth steps, for the step grid: a row a part, with its onsets. */
export interface StepGrid {
  steps: number;
  rows: readonly { name: string; onsets: readonly number[] }[];
}

export const isDrum = (role: PatternPart['role']): role is Drum => role in DRUM_NOTES;

/** Each onset's length in steps: the part's `length`, or until its next onset (the last, to the cycle's end). */
export function partLengths(part: PatternPart, steps: number): number[] {
  return part.onsets.map((at, i) => {
    const next = part.onsets[i + 1] ?? steps;
    return Math.min(part.length ?? next - at, next - at);
  });
}

/** The pattern's steps as text, for descriptions: "x..x..x.x..x..x." */
export function stepText(part: PatternPart, steps: number): string {
  return Array.from({ length: steps }, (_, i) => (part.onsets.includes(i) ? 'x' : '.')).join('');
}

/** Note values the staff can write, in steps, longest first. */
const VALUES = [16, 12, 8, 6, 4, 3, 2, 1] as const;
export type StepValue = (typeof VALUES)[number];

/**
 * Where a value may start in a bar of sixteen steps (the usual 4/4 notation): a whole at the bar's start; a half
 * or dotted half, or a dotted quarter, on beat 1 or 3; a quarter or dotted eighth on a beat; an eighth on an
 * eighth; a sixteenth anywhere. Anything else is written as tied notes.
 */
function fits(value: StepValue, at: number): boolean {
  switch (value) {
    case 16:
    case 12:
      return at === 0;
    case 8:
    case 6:
      return at % 8 === 0;
    case 4:
    case 3:
      return at % 4 === 0;
    case 2:
      return at % 2 === 0;
    case 1:
      return true;
  }
}

/**
 * A note (or rest) of `length` steps from `start`, as the written values it needs, each tied to the next: split at
 * bar lines, then the longest value that may start where it is.
 */
export function stepValues(start: number, length: number): StepValue[] {
  const out: StepValue[] = [];
  let at = start;
  let left = length;
  while (left > 0) {
    const inBar = at % STEPS_PER_BAR;
    const room = Math.min(left, STEPS_PER_BAR - inBar);
    const value = VALUES.find((v) => v <= room && fits(v, inBar)) ?? 1;
    out.push(value);
    at += value;
    left -= value;
  }
  return out;
}
