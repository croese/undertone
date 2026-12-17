/** Data the Staff draws, and the layout it reports back (for click-to-enter in StaffEntry). */
import type { KeyContext } from '../../../engine/key';
import type { Clef } from '../../../engine/notation';
import type { Pitch } from '../../../engine/pitch';
import type { VoiceName } from '../../../engine/voiceLeading';
import type { Duration, TimeSignature } from '../../../engine/rhythm';

export type StaffClef = Clef | 'grand';

/**
 * How a note is highlighted. Colour is never the only signal: the UI also says it in text. `warning` (M7) is
 * the voice-leading checker's style advice, amber; `wrong` is red.
 */
export type NoteMark = 'selected' | 'correct' | 'wrong' | 'expected' | 'warning';

export interface StaffNote {
  pitch: Pitch;
  mark?: NoteMark;
  /**
   * Four-part writing (M7): the voice this note belongs to. On a grand staff, notes with voices are drawn
   * as a chorale: soprano and alto on the treble staff, tenor and bass on the bass staff, as quarter notes
   * with the upper voice's stems up and the lower voice's down.
   */
  voice?: VoiceName;
  /**
   * A non-chord tone in this voice (M7b): the beat is drawn as two beamed eighths, the NCT before the chord
   * tone (`onBeat`: a suspension, tied over when the voice held it) or after it.
   */
  nct?: { pitch: Pitch; onBeat: boolean; mark?: NoteMark };
}

/**
 * One moment on the staff: a single note or a chord. Without a `duration` it's drawn as a whole note with
 * no meaning in time (pitch drills). With one (M5), the staff draws rhythm: stems, flags, beams, dots,
 * ties, tuplets and bar lines.
 */
export interface StaffColumn {
  notes: StaffNote[];
  duration?: Duration;
  /** A rest of `duration` (its notes are ignored). */
  rest?: boolean;
  /** Tied to the next column. */
  tie?: boolean;
  /** Marks the column (rests, or every note in rhythm-only staffs), e.g. a wrong rhythm. */
  mark?: NoteMark;
}

/** Rhythm settings for a staff whose columns have durations (M5). */
export interface StaffRhythm {
  timeSignature?: TimeSignature;
  /** A one-line percussion staff: durations only, the pitches are ignored. */
  rhythmOnly?: boolean;
  /** Beam groups as column indices; by default the engine beams by the beat. */
  beams?: number[][];
  /** Bar and beam by the time signature without drawing it ("which time signature is this?"). */
  hideTimeSignature?: boolean;
}

export interface StaffModel {
  clef: StaffClef;
  keySignature?: KeyContext;
  columns: StaffColumn[];
  rhythm?: StaffRhythm;
  width: number;
}

export interface StaveLayout {
  clef: Clef;
  /** y of the middle line, in CSS pixels relative to the staff's box. */
  middleY: number;
  /** Distance between two lines; one diatonic step is half of this. */
  lineSpacing: number;
  /** Where notes start (after clef and key signature). */
  noteStartX: number;
  endX: number;
}

export interface StaffLayout {
  staves: StaveLayout[];
  /** Centre x of each column's note heads. */
  columnX: number[];
  height: number;
}
