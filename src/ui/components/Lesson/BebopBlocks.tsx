/**
 * Lesson widget, ch. 31.11 (M9b): the bebop scale in block chords, in any key: a tonic 6th chord under 1, 3, 5 and 6,
 * the leading-tone °7 under the notes between (`harmonizeBebop`).
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { harmonizeBebop } from '../../../engine/chordScale';
import { formatPitch, letterIndex, pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

export function BebopBlocks({ keySig = 'C-major' }: { keySig?: string }) {
  const { audio } = useServices();
  const [key, setKey] = useState(() => keyFromProp(keySig));
  // The melody's tonic between C5 and F5, or down to G4: near the top of the staff either way.
  const chords = harmonizeBebop(key, letterIndex(key.tonic.letter) > 3 ? 4 : 5);
  const numbers = ['1', '2', key.mode === 'minor' ? '♭3' : '3', '4', '5', '♯5', '6', '7', '1'];
  const play = (list: typeof chords) => {
    audio.playSteps(
      list.map((c) => c.notes.map(pitchToMidi)),
      0.5,
    );
  };
  return (
    <section className={styles.widget} aria-label="Bebop scale in block chords">
      <h3>Try it: a bebop scale in block chords</h3>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} />
        <Button
          onClick={() => {
            play(chords);
          }}
        >
          ▶ Up
        </Button>
        <Button
          onClick={() => {
            play([...chords].reverse());
          }}
        >
          ▶ Down
        </Button>
      </div>
      <div className={styles.tableWrap}>
        <LabelledStaff
          clef="treble"
          columns={chords.map((c) => c.notes)}
          under={chords.map((c, i) => `${numbers[i] ?? ''}\n${c.symbol}`)}
          width={80 + chords.length * 66}
          label={chords.map((c) => `${c.symbol}: ${c.notes.map(formatPitch).join(' ')}`).join('; ')}
        />
      </div>
      <p className={styles.caption}>
        Under each chord: the melody note’s number in the scale, and the chord.
      </p>
    </section>
  );
}
