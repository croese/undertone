/**
 * The exercise framework's data model (PLAN §6, DECISIONS.md "M2 decisions").
 *
 * Exercises are pure TypeScript: a generator turns parameters + a seeded RNG into a `Question` (plain
 * data: what to show, what to play, what kind of answer to collect) and checks an `Answer` against it.
 * The UI (`src/ui/components/Drill/`) draws prompts and inputs from that data; nothing here imports
 * React. That keeps generators and checking unit-testable without a DOM.
 */
import type { CpExercise, CpStaffLine } from '../../engine/counterpoint';
import type { Embellishment } from '../../engine/embellishment';
import type { KeyContext } from '../../engine/key';
import type { Clef } from '../../engine/notation';
import type { Pitch, PitchName } from '../../engine/pitch';
import type { Duration, RhythmEvent, TimeSignature } from '../../engine/rhythm';
import type { VoiceName } from '../../engine/voiceLeading';
import type { Timeline } from '../../engine/timeline';
import type { StepGrid } from '../../engine/texture';
import type { TimedNote } from '../../engine/rhythmPlayback';
import type { Rng } from './rng';

/** read = staff → answer; write = enter on the staff; hear = sound → answer; play = answer on a keyboard. */
export type Mode = 'read' | 'write' | 'hear' | 'play';
export const MODES: readonly Mode[] = ['read', 'write', 'hear', 'play'];

/** Notes to play, one step after another; each step is a chord (one note = a melody step). */
export type PlaySteps = number[][];

export type NotationMark = 'correct' | 'wrong' | 'expected';

/**
 * One staff column, with an optional mark (`expected`, `wrong`…) per note. With a `duration` (M5) the staff
 * draws rhythm; `mark` then marks the whole column (rests, rhythm-only notes).
 */
export interface NotatedColumn {
  /**
   * With `voice` (M7) on a grand staff, the notes are drawn as a four-part chorale; `nct` (M7b) splits a
   * voice's beat into two eighths, a non-chord tone before or after the chord tone.
   */
  notes: {
    pitch: Pitch;
    mark?: NotationMark;
    voice?: VoiceName;
    nct?: { pitch: Pitch; onBeat: boolean; mark?: NotationMark };
  }[];
  duration?: Duration;
  rest?: boolean;
  tie?: boolean;
  mark?: NotationMark;
}

export interface Notation {
  clef: Clef | 'grand';
  keySignature?: KeyContext;
  columns: NotatedColumn[];
  /** Text under each column (M10): the chords' Roman numerals. Drawn in feedback. */
  labels?: string[];
  /** Parts on their own staves, each with its own rhythm (M7c, species counterpoint): `columns` is then empty. */
  lines?: CpStaffLine[];
  /** With `lines`, a new system every this many bars (M8b: a phrase a row). */
  barsPerSystem?: number;
  /** Rhythm (M5): time signature, a one-line rhythm-only staff, explicit beams (column indices). */
  rhythm?: {
    timeSignature?: TimeSignature;
    rhythmOnly?: boolean;
    beams?: number[][];
    /** Bar and beam by the time signature without showing it. */
    hideTimeSignature?: boolean;
    /** Performance markings (engine/markings.ts), e.g. "0:p 0-3:cresc". */
    markings?: string;
  };
}

/**
 * Sound with exact timing (M5: rhythms): notes and metronome clicks, in seconds from the start. Played on
 * the audio clock (AudioService.playTimed) instead of `audio`'s even steps.
 */
export interface TimedSound {
  /** M8c: a velocity (dynamics) and a voice (drums, or a synth lead) as well. */
  notes: TimedNote[];
  clicks?: { at: number; level: 'bar' | 'beat' | 'division' }[];
}

export interface Prompt {
  /** The instruction, e.g. "Name this interval." */
  text: string;
  staff?: Notation;
  /** Played when the question appears (if sound is on) and by the "Play again" button. */
  audio?: PlaySteps;
  /**
   * Sets up the key before `audio` (functional ear training, PLAN §7): a short cadence played first,
   * quickly, then a rest. "Play again" plays both; "Without the cadence" just `audio`.
   */
  context?: PlaySteps;
  /** Timed sound (rhythms): played instead of `audio`. */
  timed?: TimedSound;
  /** Labelled spans over `timed` (M8b: sections, phrases), drawn as a timeline that follows playback. */
  timeline?: Timeline;
  /** A pattern's parts as rows of sixteenth steps (M8c), its playhead following `timeline`. */
  grid?: StepGrid;
}

export interface ChoiceOption {
  id: string;
  label: string;
  /** Read by screen readers instead of `label` (e.g. "major 3rd" for "M3"). */
  longLabel?: string;
  /**
   * A letter key that picks this option (note names: "c" picks C). While answer buttons with letter keys
   * are on screen, those letters don't play the computer-keyboard piano. Or a number of one or two digits ("10" for a
   * 10th): then numbers pick options only by these keys, not by their place.
   */
  key?: string;
  /** Drawn in the button (M5: "which rhythm did you hear?"). */
  staff?: Notation;
}

/** One accidental placed in a key signature: where, and sharp (+1) or flat (-1). */
export interface PlacedAccidental {
  position: number;
  accidental: number;
}

/** [11, 2, 3] · (014) · 101100 · 11, 2, 3. */
export type NumbersFormat = 'set' | 'prime' | 'vector' | 'list';

/** What kind of answer to collect. */
export type AnswerSpec =
  | { kind: 'choice'; options: ChoiceOption[] }
  /** Write on a staff. `given` notes start on the staff (e.g. the lower note of an interval). */
  | {
      kind: 'staff';
      clef: Clef | 'grand';
      keySignature?: KeyContext;
      given: Pitch[][];
      maxColumns: number;
      maxNotesPerColumn: number;
      /**
       * Notes the prompt names: a played note that sounds like one of them, in any octave, is spelled like it. Only for
       * played notes; typed and clicked ones stay as written.
       */
      playedAs?: PitchName[];
    }
  /** Play `count` notes on a keyboard (together or one after another; either is accepted). */
  | { kind: 'notes'; count: number }
  /**
   * Play `steps` moments in order (sight-reading, scales). With `notesPerStep` 1 every key press is a
   * step, so legato playing works; with more, each captured chord is a step (and with latch on, each
   * Submit).
   */
  | {
      kind: 'steps';
      steps: number;
      notesPerStep: number;
      /**
       * Several lengths are right (M9b: any scale that fits a chord): the answer ends on this note, in any octave,
       * once something has been played before it, or after `steps`.
       */
      until?: Pitch;
    }
  /**
   * Enter a row of numbers in order (M9c, set theory): with buttons, or typed, T and E being 10 and 11. `format` is how
   * the row is written. With `length` the row has exactly that many; without, working out how many is part of the answer.
   */
  | { kind: 'numbers'; format: NumbersFormat; length?: number }
  /** Write a key signature: place sharps or flats on the staff. */
  | { kind: 'keySignature'; clef: Clef; maxAccidentals: number }
  /**
   * Tap a rhythm (M5b), on Space or any piano key, along with `clicks` (a count-in bar, and the beats if
   * the drill keeps them). Taps are timed from `countIn` seconds (where the rhythm starts) and collected
   * for `length` seconds after it.
   */
  | {
      kind: 'taps';
      clicks: { at: number; level: 'bar' | 'beat' | 'division' }[];
      countIn: number;
      length: number;
      /** Notes to tap (ties joined, rests left out). */
      notes: number;
      beatSeconds: number;
    }
  /**
   * Write a rhythm on a one-line staff (M5b): `bars` bars of `timeSignature`, starting from `given`
   * (e.g. the start of a bar to finish).
   */
  | { kind: 'rhythm'; timeSignature: TimeSignature; bars: number; given: RhythmEvent[] }
  /**
   * Write a melody with its rhythm (M6b melodic dictation): StaffEntry's pitched rhythm mode, `bars` bars
   * of `timeSignature` in a key, starting from the `given` notes (one per column) and their rhythm.
   */
  | {
      kind: 'melody';
      clef: Clef;
      keySignature: KeyContext;
      timeSignature: TimeSignature;
      bars: number;
      given: Pitch[];
      givenRhythm: RhythmEvent[];
    }
  /**
   * Write (or play in) four parts on a grand staff (M7): one column per chord, each four slots bass first
   * (null: not written yet). `given` starts on the staff (e.g. the bass); `labels` go under the columns.
   */
  | {
      kind: 'satb';
      keySignature: KeyContext;
      given: (Pitch | null)[][];
      labels: string[];
      /** Offer non-chord tones for the selected note (M7b). */
      offerNcts?: boolean;
      /** The given notes can't change: only non-chord tones are added (the embellish drill, M7b). */
      notesLocked?: boolean;
    }
  /**
   * Harmonic dictation (M10): write the bass line on a bass staff and choose a Roman numeral for each of `length`
   * chords, in any order, then check both at once. The first chord's bass note and numeral are given.
   */
  | {
      kind: 'bassNumerals';
      keySignature: KeyContext;
      length: number;
      given: { bass: Pitch; numeral: string };
      /** The numerals to choose from: `id` as the progression parser reads it, e.g. "ii6". */
      options: ChoiceOption[];
    }
  /** Write a species counterpoint (M7c): one note per slot of the species' rhythm, against the c.f. */
  | { kind: 'counterpoint'; exercise: CpExercise };

export type Answer =
  | { kind: 'choice'; id: string }
  | { kind: 'staff'; columns: Pitch[][] }
  | { kind: 'notes'; midis: number[] }
  | { kind: 'steps'; steps: number[][] }
  | { kind: 'numbers'; values: number[] }
  | { kind: 'keySignature'; accidentals: PlacedAccidental[] }
  /** Tap times in seconds from the rhythm's start, with the calibrated latency already taken off. */
  | { kind: 'taps'; times: number[] }
  | { kind: 'rhythm'; events: RhythmEvent[] }
  /** One column per event: its notes (ignored for rests) and its rhythm. */
  | { kind: 'melody'; columns: Pitch[][]; events: RhythmEvent[] }
  /**
   * Four parts per chord, bass first; null where a voice wasn't written. `ncts` (M7b): each chord's non-chord
   * tones, by voice.
   */
  | { kind: 'satb'; columns: (Pitch | null)[][]; ncts?: (Embellishment | null)[][] }
  /** The bass notes as far as they were written, and a numeral's id per chord (null: not chosen). */
  | { kind: 'bassNumerals'; bass: Pitch[]; numerals: (string | null)[] }
  /** The counterpoint's notes, one per slot (null: not written). */
  | { kind: 'counterpoint'; line: (Pitch | null)[] };

/** A mistake as data: what was expected vs. what was given (PLAN §6 "Mistake tracking"). */
export interface Confusion {
  /** Topic the labels belong to, e.g. "interval". */
  topic: string;
  expected: string;
  given: string;
}

/** Taps against the rhythm (M5b), for the feedback's timeline. Times in seconds from the rhythm's start. */
export interface TapFeedback {
  /** Each note to tap, and the tap that hit it (null: missed). */
  notes: { onset: number; tap: number | null }[];
  /** Taps that hit no note. */
  extra: number[];
  /** How far a tap may be from its note. */
  window: number;
  beatSeconds: number;
  beatsPerBar: number;
  /** The rhythm's length. */
  seconds: number;
}

export interface Feedback {
  /** Specific explanation (PLAN §10: every wrong answer says why). */
  message: string;
  /** The correct answer, notated (always shown). */
  answer: Notation;
  /** The user's answer, notated with differences marked, when it was entered as notes. */
  given?: Notation;
  /** Plays the correct answer. */
  audio: PlaySteps;
  /** Played before `audio` to set up the key (functional ear training). */
  context?: PlaySteps;
  /** Timed sound (rhythms): played instead of `audio`. */
  timed?: TimedSound;
  /** Labelled spans over `timed` (M8b), the answer's analysis: drawn as a timeline that follows playback. */
  timeline?: Timeline;
  /** The answer's pattern as a step grid (M8c), following `timeline`. */
  grid?: StepGrid;
  /** Tapped rhythms: the taps on a timeline. */
  taps?: TapFeedback;
}

export interface CheckResult {
  correct: boolean;
  feedback: Feedback;
  confusion?: Confusion;
}

/** A generated question. `data` is the generator's own record of it, used by `check`. */
export interface Question<D = unknown> {
  id: string;
  generator: string;
  mode: Mode;
  prompt: Prompt;
  input: AnswerSpec;
  data: D;
}

/**
 * A question type (PLAN §6). `P` is its parameter object after merging the drill's params with a tier's.
 * `parse` validates raw JSON params (zod) and throws with a readable message when they're wrong.
 */
export interface Generator<P = unknown, D = unknown> {
  id: string;
  modes: readonly Mode[];
  parse(params: unknown): P;
  generate(rng: Rng, params: P, mode: Mode): Question<D>;
  check(question: Question<D>, answer: Answer): CheckResult;
  /** A correct answer (for tests, and to check that every generated question can be answered). */
  solve(question: Question<D>): Answer;
  /**
   * Narrow the params to practise one confusion (M3b targeted drills): e.g. just m6 and M6, or PAC and
   * IAC. Returns null when the confusion doesn't map onto the params (the targeted drill is then the
   * same drill and tier). Labels are as the generator logged them in `Confusion`.
   */
  focus?(params: P, confusion: Confusion): P | null;
  /**
   * False when this generator's read and hear questions are answered by tapping or writing (M5b), which
   * the placement test leaves out: it checks knowledge, before tap latency has been calibrated. So are the extra lessons' drills.
   */
  placement?: boolean;
}

/** Two different values, or null (a targeted drill needs both sides of the confusion). */
export function confusedPair<T>(a: T | undefined, b: T | undefined): [T, T] | null {
  return a !== undefined && b !== undefined && a !== b ? [a, b] : null;
}
