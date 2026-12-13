/**
 * Diatonic chord ladder (book ch. 7.2–7.3, 8.3; PLAN §8 ch. 7 widget): the seven chords of the current
 * key, from vii° at the top down to I, with Roman numeral, chord symbol, quality and notes, and all
 * seven on a staff. Click a rung to hear it. Triads or seventh chords. In minor, V and vii° use the
 * raised leading tone, as in the drills (engine `diatonicChord`).
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { chordQualityName, voiceChord } from '../../../engine/chord';
import { formatKey, type KeyContext } from '../../../engine/key';
import { formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { diatonicChord, romanNumeral } from '../../../engine/roman';
import { voiceProgression } from '../../../engine/voicing';
import { Button } from '../Button';
import { RomanNumeral } from '../RomanNumeral/RomanNumeral';
import { Staff } from '../Staff/Staff';
import styles from './ChordLadder.module.css';

const DEGREES = [7, 6, 5, 4, 3, 2, 1];

/** The usual function of a chord (book ch. 9 goes further; iii and vi are left unmarked here). */
function functionOf(degree: number): 'tonic' | 'predominant' | 'dominant' | undefined {
  if (degree === 1) return 'tonic';
  if (degree === 2 || degree === 4) return 'predominant';
  if (degree === 5 || degree === 7) return 'dominant';
  return undefined;
}

export function ChordLadder({ keyContext }: { keyContext: KeyContext }) {
  const { audio } = useServices();
  const [sevenths, setSevenths] = useState(false);
  const rungs = DEGREES.map((degree) => {
    const chord = diatonicChord(keyContext, degree, sevenths);
    return { degree, chord, analysis: romanNumeral(chord, keyContext) };
  });
  // On the staff the chords climb the scale: each root at or above the tonic.
  const tonicOctave = pitchToMidi({ ...keyContext.tonic, octave: 4 }) > 67 ? 3 : 4;
  const tonicMidi = pitchToMidi({ ...keyContext.tonic, octave: tonicOctave });
  const columns = [...rungs].reverse().map(({ chord }) => {
    const below = pitchToMidi({ ...chord.root, octave: tonicOctave }) < tonicMidi;
    return {
      notes: voiceChord(chord, tonicOctave + (below ? 1 : 0)).map((pitch) => ({ pitch })),
    };
  });

  return (
    <div className={styles.ladder}>
      <div className={styles.controls} role="group" aria-label="Chord size">
        <Button
          pressed={!sevenths}
          onClick={() => {
            setSevenths(false);
          }}
        >
          Triads
        </Button>
        <Button
          pressed={sevenths}
          onClick={() => {
            setSevenths(true);
          }}
        >
          Seventh chords
        </Button>
      </div>
      <Staff
        clef="treble"
        keySignature={keyContext}
        columns={columns}
        label={`Diatonic ${sevenths ? 'seventh chords' : 'triads'} in ${formatKey(keyContext)}`}
      />
      <ol className={styles.rungs} aria-label={`Chords in ${formatKey(keyContext)}`}>
        {rungs.map(({ degree, chord, analysis }) => (
          <li key={degree}>
            <button
              type="button"
              className={styles.rung}
              data-function={functionOf(degree)}
              aria-label={`${analysis?.text ?? ''}: ${chord.symbol}, ${chordQualityName(chord.quality)}, ${chord.tones.map(formatPitchName).join(' ')}. Play`}
              onClick={() => {
                const voiced = voiceProgression([chord])[0] ?? [];
                audio.playSteps([voiced.map(pitchToMidi)], 1.6);
              }}
            >
              <span className={styles.numeral}>
                {analysis ? <RomanNumeral analysis={analysis} /> : null}
              </span>
              <span className={styles.symbol}>{chord.symbol}</span>
              <span className={styles.quality}>{chordQualityName(chord.quality)}</span>
              <span className={styles.notes}>{chord.tones.map(formatPitchName).join(' ')}</span>
              <span className={styles.function}>{functionOf(degree) ?? ''}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
