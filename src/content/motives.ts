/**
 * Motives for the melodic-alteration drill and the motive widget (book ch. 11, M8a; DECISIONS "M8a decisions"),
 * as data: melodies as text (`engine/melody.ts` `parseMelody`), read by `exercises/motives.ts`. All written
 * for Undertone, none a quotation, each one bar of 4/4 at most, from the key's own notes. Bach's Invention
 * No. 1 (public domain), the book's example, is quoted in the lessons themselves.
 */

export interface MotiveData {
  id: string;
  /** "C major", "a minor". */
  key: string;
  notes: string;
}

export const MOTIVE_DATA: readonly MotiveData[] = [
  { id: 'c-major-turn', key: 'C major', notes: 'C5/8 D5/8 E5/8 C5/8 G5/q E5/q' },
  { id: 'g-major-leap', key: 'G major', notes: 'G4/q D5/8 C5/8 B4/8 A4/8 G4/q' },
  { id: 'f-major-dotted', key: 'F major', notes: 'F4/q. G4/8 A4/q C5/q' },
  { id: 'd-major-run', key: 'D major', notes: 'D5/16 E5/16 F♯5/16 G5/16 A5/8 F♯5/8 D5/q r/q' },
  { id: 'b-flat-major-call', key: 'B♭ major', notes: 'B♭4/8 D5/8 F5/q E♭5/8 D5/8 C5/q' },
  { id: 'a-minor-sigh', key: 'a minor', notes: 'E5/q C5/8 B4/8 A4/h' },
  { id: 'd-minor-climb', key: 'd minor', notes: 'D4/8 F4/8 A4/8 D5/8 C5/q D5/q' },
  { id: 'e-minor-dance', key: 'e minor', notes: 'E5/8 B4/8 G4/8 B4/8 E5/q. D5/8' },
  { id: 'g-minor-question', key: 'g minor', notes: 'G4/q B♭4/q D5/q. C5/8' },
  { id: 'c-minor-turn', key: 'c minor', notes: 'C5/8 E♭5/8 D5/8 B♭4/8 C5/h' },
];
