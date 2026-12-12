/** Data the Staff draws, and the layout it reports back (for click-to-enter in StaffEntry). */
import type { KeyContext } from '../../../engine/key';
import type { Clef } from '../../../engine/notation';
import type { Pitch } from '../../../engine/pitch';

export type StaffClef = Clef | 'grand';

/** How a note is highlighted. Colour is never the only signal: the UI also says it in text. */
export type NoteMark = 'selected' | 'correct' | 'wrong' | 'expected';

export interface StaffNote {
  pitch: Pitch;
  mark?: NoteMark;
}

/** One moment on the staff: a single note or a chord (whole notes, no rhythm until M5). */
export interface StaffColumn {
  notes: StaffNote[];
}

export interface StaffModel {
  clef: StaffClef;
  keySignature?: KeyContext;
  columns: StaffColumn[];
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
