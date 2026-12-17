/**
 * Cantus firmi for species counterpoint (book ch. 30, M7c; DECISIONS "M7c decisions"), as data: the notes as
 * text, read into pitches by `exercises/cantusFirmi.ts` (as drill JSON is by `exercises/drills.ts`).
 *
 * Fux's six, one per modal final, as he uses them throughout *Gradus ad Parnassum* (1725, public domain). The
 * pitches and octaves follow the transcription in Open Music Theory 2e, "Gradus ad Parnassum Exercises" (Gotham
 * et al., CC BY-SA 4.0). The originals were written for Undertone: stepwise for the most part, one high point,
 * leaps of a 3rd or 4th turned back, ending 2̂–1̂.
 */
import type { ModeName } from '../engine/counterpoint';

export interface CantusFirmusData {
  id: string;
  source: 'fux' | 'original';
  /** The final, as a note name: "D", "B♭". */
  final: string;
  mode: ModeName;
  /** The notes, one per bar: "D4 F4 E4 …". */
  notes: string;
}

const cf = (
  id: string,
  source: CantusFirmusData['source'],
  final: string,
  mode: ModeName,
  notes: string,
): CantusFirmusData => ({ id, source, final, mode, notes });

export const CANTUS_FIRMUS_DATA: readonly CantusFirmusData[] = [
  cf('fux-d', 'fux', 'D', 'dorian', 'D4 F4 E4 D4 G4 F4 A4 G4 F4 E4 D4'),
  cf('fux-e', 'fux', 'E', 'phrygian', 'E4 C4 D4 C4 A3 A4 G4 E4 F4 E4'),
  cf('fux-f', 'fux', 'F', 'lydian', 'F3 G3 A3 F3 D3 E3 F3 C4 A3 F3 G3 F3'),
  cf('fux-g', 'fux', 'G', 'mixolydian', 'G3 C4 B3 G3 C4 E4 D4 G4 E4 C4 D4 B3 A3 G3'),
  cf('fux-a', 'fux', 'A', 'aeolian', 'A3 C4 B3 D4 C4 E4 F4 E4 D4 C4 B3 A3'),
  cf('fux-c', 'fux', 'C', 'ionian', 'C4 E4 F4 G4 E4 A4 G4 E4 F4 E4 D4 C4'),
  cf('c-major', 'original', 'C', 'major', 'C4 E4 D4 F4 E4 A4 G4 E4 D4 C4'),
  cf('g-major', 'original', 'G', 'major', 'G3 B3 A3 G3 C4 B3 D4 C4 A3 G3'),
  cf('f-major', 'original', 'F', 'major', 'F4 G4 A4 B♭4 A4 D5 C5 B♭4 A4 G4 F4'),
  cf('d-minor', 'original', 'D', 'minor', 'D4 E4 F4 D4 G4 F4 B♭4 A4 F4 E4 D4'),
  cf('e-minor', 'original', 'E', 'minor', 'E4 G4 F♯4 A4 G4 B4 A4 F♯4 E4'),
  cf('g-minor', 'original', 'G', 'minor', 'G3 B♭3 A3 C4 B♭3 D4 E♭4 D4 B♭3 A3 G3'),
];
