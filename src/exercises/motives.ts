/** The motives (`content/motives.ts`) read into keys and melodies (M8a). */
import { MOTIVE_DATA } from '../content/motives';
import { formatKey, key, type KeyContext } from '../engine/key';
import { type MelodyNote, parseMelody } from '../engine/melody';

export interface Motive {
  id: string;
  key: KeyContext;
  /** "C major", "a minor". */
  label: string;
  notes: MelodyNote[];
}

/** "B♭ major", "a minor". */
export function keyOf(text: string): KeyContext {
  const [tonic = '', mode = ''] = text.split(' ');
  if (mode !== 'major' && mode !== 'minor') throw new Error(`Not a key: ${text}`);
  return key(tonic.charAt(0).toUpperCase() + tonic.slice(1), mode);
}

export const MOTIVES: readonly Motive[] = MOTIVE_DATA.map((d) => {
  const k = keyOf(d.key);
  return { id: d.id, key: k, label: formatKey(k), notes: parseMelody(d.notes) };
});

export const motive = (id: string) => MOTIVES.find((m) => m.id === id);
