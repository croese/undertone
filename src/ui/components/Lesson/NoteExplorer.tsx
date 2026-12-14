/**
 * Lesson widget, ch. 1 (PLAN §8: staff + keyboard linked view, clef switcher). Play notes on the piano at
 * the bottom of the page, a MIDI keyboard or the computer keys, and they appear on the staff in the chosen
 * clef, named with their octave (C4 = middle C) and, for one note, every other spelling of that key.
 * Spelled in the current key (C major unless one was chosen in the Sandbox), as everywhere else.
 */
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { CLEFS } from '../../../engine/notation';
import { formatPitch, midiToPitchCandidates } from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';
import { useInputStore } from '../../../state/inputStore';
import { selectCurrentKey, useKeyStore } from '../../../state/keyStore';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import type { StaffClef } from '../Staff/types';
import styles from './Lesson.module.css';

const CLEF_NAMES: Record<StaffClef, string> = {
  treble: 'Treble',
  bass: 'Bass',
  alto: 'Alto',
  tenor: 'Tenor',
  grand: 'Grand staff',
};

function isStaffClef(c: string): c is StaffClef {
  return c === 'grand' || (CLEFS as readonly string[]).includes(c);
}

export interface NoteExplorerProps {
  /** Which clefs to offer, "|"-separated; default all four plus the grand staff. */
  clefs?: string;
  /** Show other spellings of a single note (enharmonics). */
  enharmonics?: boolean;
}

export function NoteExplorer({ clefs, enharmonics = false }: NoteExplorerProps) {
  const offered: StaffClef[] = clefs
    ? clefs
        .split('|')
        .map((c) => c.trim())
        .filter(isStaffClef)
    : ['grand', ...CLEFS];
  const [clef, setClef] = useState<StaffClef>(offered[0] ?? 'treble');
  const { held, lastChord } = useInputStore(
    useShallow((s) => ({ held: s.held, lastChord: s.lastChord })),
  );
  const key = useKeyStore(selectCurrentKey);
  const midis = [...(held.length > 0 ? held : (lastChord ?? []))].sort((a, b) => a - b);
  const pitches = spellNotes(midis, key);
  const single = midis.length === 1 ? midis[0] : undefined;
  const others =
    enharmonics && single !== undefined
      ? midiToPitchCandidates(single).filter(
          (p) => !pitches.some((q) => formatPitch(q) === formatPitch(p)),
        )
      : [];

  return (
    <section className={styles.widget} aria-label="Note explorer">
      <h3>Try it: play some notes</h3>
      {offered.length > 1 && (
        <div className={styles.controls} role="group" aria-label="Clef">
          {offered.map((c) => (
            <Button
              key={c}
              pressed={clef === c}
              onClick={() => {
                setClef(c);
              }}
            >
              {CLEF_NAMES[c]}
            </Button>
          ))}
        </div>
      )}
      <Staff
        clef={clef}
        columns={pitches.length ? [{ notes: pitches.map((pitch) => ({ pitch })) }] : []}
        width={220}
        label={pitches.length ? `Notes: ${pitches.map(formatPitch).join(', ')}` : 'Empty staff'}
      />
      <p role="status" className={styles.caption}>
        {pitches.length === 0
          ? 'Play a note on the piano below (or a MIDI keyboard, or the computer keys A–K).'
          : `${pitches.length === 1 ? 'Note' : 'Notes'}: ${pitches.map(formatPitch).join(', ')}`}
        {others.length > 0 && ` · Same key, other names: ${others.map(formatPitch).join(', ')}`}
      </p>
    </section>
  );
}
