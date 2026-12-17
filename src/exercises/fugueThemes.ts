/** The fugue subjects and invention themes (`content/fugueThemes.ts`) read into keys and melodies (M7d). */
import { FUGUE_SUBJECT_DATA, INVENTION_THEME_DATA } from '../content/fugueThemes';
import { type MelodyNote, parseMelody } from '../engine/fugue';
import { formatKey, key, type KeyContext } from '../engine/key';
import { parsePitch, type Pitch } from '../engine/pitch';

export interface FugueSubject {
  id: string;
  key: KeyContext;
  /** "C major", "a minor". */
  label: string;
  notes: MelodyNote[];
}

export interface InventionThemeEntry {
  id: string;
  key: KeyContext;
  label: string;
  notes: MelodyNote[];
  landing: Pitch;
}

/** "B♭ major", "a minor". */
function keyOf(text: string): KeyContext {
  const [tonic = '', mode = ''] = text.split(' ');
  if (mode !== 'major' && mode !== 'minor') throw new Error(`Not a key: ${text}`);
  return key(tonic.charAt(0).toUpperCase() + tonic.slice(1), mode);
}

export const FUGUE_SUBJECTS: readonly FugueSubject[] = FUGUE_SUBJECT_DATA.map((d) => {
  const k = keyOf(d.key);
  return { id: d.id, key: k, label: formatKey(k), notes: parseMelody(d.notes) };
});

export const INVENTION_THEMES: readonly InventionThemeEntry[] = INVENTION_THEME_DATA.map((d) => {
  const k = keyOf(d.key);
  return {
    id: d.id,
    key: k,
    label: formatKey(k),
    notes: parseMelody(d.notes),
    landing: parsePitch(d.landing),
  };
});

export const fugueSubject = (id: string) => FUGUE_SUBJECTS.find((s) => s.id === id);
export const inventionTheme = (id: string) => INVENTION_THEMES.find((t) => t.id === id);
