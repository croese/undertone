/**
 * Lesson widget, ch. 6.4 (PLAN §8 ch. 6: live chord namer). Play any notes, spread out or doubled, on the
 * piano at the bottom of the page, a MIDI keyboard or the computer keys: they appear on the grand staff
 * and the namer reads them as a chord (root, quality, inversion, symbol), as in the Sandbox. The last
 * chord stays after you let go. `jazz` (ch. 31, M9a) also names extended and altered chords.
 */
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { formatKey } from '../../../engine/key';
import { nameNotes } from '../../../engine/namer';
import { formatPitch } from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';
import { useInputStore } from '../../../state/inputStore';
import { selectCurrentKey, useKeyStore } from '../../../state/keyStore';
import { NamerReadout } from '../LiveNamer/NamerReadout';
import { Staff } from '../Staff/Staff';
import styles from './Lesson.module.css';

export function ChordNamer({ jazz = false }: { jazz?: boolean }) {
  const { held, lastChord } = useInputStore(
    useShallow((s) => ({ held: s.held, lastChord: s.lastChord })),
  );
  const key = useKeyStore(selectCurrentKey);
  const midis = useMemo(
    () => [...(held.length > 0 ? held : (lastChord ?? []))].sort((a, b) => a - b),
    [held, lastChord],
  );
  const result = useMemo(() => nameNotes(midis, key, { jazz }), [midis, key, jazz]);
  // A named jazz chord's own spelling (its ♯9, its ♭5); otherwise the key's.
  const pitches = result.kind === 'jazz' ? result.pitches : spellNotes(midis, key);

  return (
    <section className={styles.widget} aria-label="Chord namer">
      <h3>Try it: play a chord, any way you like</h3>
      <div className={styles.widgetRow}>
        <Staff
          clef="grand"
          columns={pitches.length ? [{ notes: pitches.map((pitch) => ({ pitch })) }] : []}
          width={200}
          label={pitches.length ? `Notes: ${pitches.map(formatPitch).join(', ')}` : 'Empty staff'}
        />
        <div aria-live="polite">
          <NamerReadout result={result} keyName={formatKey(key)} />
        </div>
      </div>
      <p className={styles.caption}>
        Use the piano at the bottom of the page, a MIDI keyboard or the computer keys (A–K). Spread
        the notes out, double some, put another note in the bass, and watch the name.
      </p>
    </section>
  );
}
