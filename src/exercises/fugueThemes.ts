/** The fugue subjects and invention themes (`content/fugueThemes.ts`) read into keys and melodies (M7d). */
import { FUGUE_SUBJECT_DATA, INVENTION_THEME_DATA } from '../content/fugueThemes';
import { fugueAnswer, type MelodyNote, parseMelody } from '../engine/fugue';
import { intervalBetween, transpose } from '../engine/interval';
import { formatKey, key, keyFromSignature, type KeyContext, signatureCount } from '../engine/key';
import { parsePitch, type Pitch, pitchToMidi } from '../engine/pitch';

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

/**
 * The subject moved to the key of its mode with `count` sharps (+) or flats (−), its tonic in the octave
 * nearest its own; null if it or its answer would need a double sharp or flat. Its own key gives it back.
 */
export function subjectIn(s: FugueSubject, count: number): FugueSubject | null {
  if (count === signatureCount(s.key)) return s;
  const k = keyFromSignature(count, s.key.mode);
  const from: Pitch = { ...s.key.tonic, octave: 4 };
  const to = [3, 4, 5]
    .map((octave): Pitch => ({ ...k.tonic, octave }))
    .reduce((best, p) =>
      Math.abs(pitchToMidi(p) - pitchToMidi(from)) < Math.abs(pitchToMidi(best) - pitchToMidi(from))
        ? p
        : best,
    );
  const up = pitchToMidi(to) >= pitchToMidi(from);
  const shift = up ? intervalBetween(from, to) : intervalBetween(to, from);
  const notes = s.notes.map((n) =>
    n.pitch ? { ...n, pitch: transpose(n.pitch, shift, up ? 'up' : 'down') } : n,
  );
  const moved = { ...s, key: k, label: formatKey(k), notes };
  const plain = (ns: readonly MelodyNote[]) =>
    ns.every((n) => !n.pitch || Math.abs(n.pitch.accidental) <= 1);
  return plain(notes) && plain(fugueAnswer(notes, k).notes) ? moved : null;
}

/** The signatures, up to `max` sharps or flats, a subject can move to (its own included, if in range). */
export function signaturesFor(s: FugueSubject, max: number): number[] {
  const out: number[] = [];
  for (let c = -max; c <= max; c++) if (subjectIn(s, c)) out.push(c);
  return out;
}
