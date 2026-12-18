/**
 * Fugue subjects and invention themes (book ch. 30.7–30.8, M7d; DECISIONS "M7d decisions"), as data: melodies
 * as text (`engine/melody.ts` `parseMelody`), read by `exercises/fugueThemes.ts`. All written for Undertone:
 * none is a quotation. The answers are worked out by the engine, not stored.
 */

export interface FugueSubjectData {
  id: string;
  /** "C major", "a minor". */
  key: string;
  /** Whole bars of 4/4. */
  notes: string;
}

export interface InventionThemeData {
  id: string;
  key: string;
  /** One bar of 4/4, drawn from the key's own notes (natural minor in minor). */
  notes: string;
  /** The note the theme leads to on the next downbeat. */
  landing: string;
}

export const FUGUE_SUBJECT_DATA: readonly FugueSubjectData[] = [
  {
    id: 'c-major',
    key: 'C major',
    notes: 'C4/8 D4/8 E4/8 F4/8 G4/q E4/8 C4/8 F4/8 E4/8 D4/8 C4/8 D4/q C4/q',
  },
  {
    id: 'g-major',
    key: 'G major',
    notes: 'G4/q D5/q B4/8 C5/8 D5/8 B4/8 A4/8 B4/8 C5/8 A4/8 F♯4/q G4/q',
  },
  {
    id: 'f-major',
    key: 'F major',
    notes: 'A4/8 B♭4/8 C5/q F4/q G4/8 A4/8 B♭4/q A4/8 G4/8 F4/h',
  },
  {
    id: 'd-major',
    key: 'D major',
    notes: 'A4/q D5/q C♯5/8 B4/8 A4/8 B4/8 G4/8 A4/8 B4/8 G4/8 E4/q D4/q',
  },
  {
    id: 'b-flat-major',
    key: 'B♭ major',
    notes: 'B♭4/q F4/q G4/8 A4/8 B♭4/8 C5/8 D5/8 C5/8 B♭4/8 A4/8 B♭4/h',
  },
  {
    id: 'a-minor',
    key: 'a minor',
    notes: 'A4/q E5/q C5/8 D5/8 E5/8 C5/8 B4/8 A4/8 G♯4/8 B4/8 A4/h',
  },
  {
    id: 'd-minor',
    key: 'd minor',
    notes: 'D4/8 E4/8 F4/8 G4/8 A4/q B♭4/q A4/8 G4/8 F4/8 E4/8 D4/h',
  },
  {
    id: 'e-minor',
    key: 'e minor',
    notes: 'B3/q E4/8 D♯4/8 E4/q G4/q F♯4/8 E4/8 D♯4/8 F♯4/8 E4/h',
  },
  {
    id: 'g-minor',
    key: 'g minor',
    notes: 'G4/8 D4/8 G4/8 A4/8 B♭4/q A4/8 G4/8 F♯4/8 G4/8 A4/8 F♯4/8 G4/h',
  },
  {
    id: 'c-minor',
    key: 'c minor',
    notes: 'E♭4/8 D4/8 C4/8 D4/8 E♭4/8 F4/8 G4/q A♭4/8 G4/8 F4/8 E♭4/8 D4/8 B3/8 C4/q',
  },
];

export const INVENTION_THEME_DATA: readonly InventionThemeData[] = [
  {
    id: 'c-major',
    key: 'C major',
    notes: 'r/16 E4/16 F4/16 G4/16 C5/8 G4/8 A4/16 G4/16 F4/16 E4/16 D4/8 G4/8',
    landing: 'E4',
  },
  {
    id: 'g-major',
    key: 'G major',
    notes: 'G4/8 B4/16 A4/16 G4/8 D5/8 E5/16 D5/16 C5/16 B4/16 A4/8 F♯4/8',
    landing: 'G4',
  },
  {
    id: 'f-major',
    key: 'F major',
    notes: 'F4/8 A4/8 C5/16 B♭4/16 A4/16 G4/16 A4/8 F4/8 G4/16 A4/16 B♭4/16 G4/16',
    landing: 'A4',
  },
  {
    id: 'a-minor',
    key: 'a minor',
    notes: 'A4/16 B4/16 C5/16 A4/16 E5/8 A4/8 D5/16 C5/16 B4/16 C5/16 A4/8 E4/8',
    landing: 'A4',
  },
  {
    id: 'd-minor',
    key: 'd minor',
    notes: 'D4/8 F4/16 E4/16 D4/8 A4/8 B♭4/16 A4/16 G4/16 F4/16 E4/8 G4/8',
    // Not F4: a minor theme landing on 3̂ leaves the upper voice on the raised 7th in bar 4 (C♯), a diminished
    // 4th below the closing 3̂ (F).
    landing: 'A4',
  },
];
