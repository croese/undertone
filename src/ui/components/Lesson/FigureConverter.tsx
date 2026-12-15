/**
 * Lesson widget, ch. 16 (PLAN §8: figure ↔ inversion converter). Choose a chord of the key and a figure (or
 * inversion): the chord appears on the grand staff with that member in the bass, with the full intervals
 * above the bass, the figures as written (with any accidental the key signature doesn't give: engine
 * `figuresFor`) and its Roman numeral. Choosing a figure is the other direction: figures → inversion.
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { figuredBassFor, MEMBER_NAMES } from '../../../engine/chord';
import { figuresFor, intervalsAboveBass } from '../../../engine/figuredBass';
import { formatKey, keyId } from '../../../engine/key';
import { formatPitch, formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { diatonicChord, romanNumeral } from '../../../engine/roman';
import { voiceProgression } from '../../../engine/voicing';
import { romanLabel } from '../../../exercises/generators/harmony';
import { Button } from '../Button';
import { RomanNumeral } from '../RomanNumeral/RomanNumeral';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const INVERSION_NAMES = ['root position', 'first inversion', 'second inversion', 'third inversion'];

export interface FigureConverterProps {
  /** Starting key, e.g. "C-major". */
  keySig?: string;
  /** Start with seventh chords ("true") instead of triads. */
  sevenths?: string;
}

export function FigureConverter({ keySig, sevenths = 'false' }: FigureConverterProps) {
  const { audio } = useServices();
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [degree, setDegree] = useState(5);
  const [seventh, setSeventh] = useState(sevenths === 'true');
  const [inversion, setInversion] = useState(0);
  const chord = diatonicChord(key, degree, seventh, inversion);
  const analysis = romanNumeral(chord, key);
  const voiced = voiceProgression([chord])[0] ?? [];
  const full = [...intervalsAboveBass(seventh, inversion)].reverse().join('/');
  const written = figuresFor(chord, key);
  const options = seventh ? [0, 1, 2, 3] : [0, 1, 2];
  // Root-position triads have no figures; the buttons show 5/3 so there's something to click.
  const abbreviation = (inv: number) => figuredBassFor(chord.quality, inv) || '5/3';

  return (
    <section className={styles.widget} aria-label="Figures and inversions">
      <h3>Try it: figures and inversions</h3>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} />
        <label>
          Chord{' '}
          <select
            value={degree}
            onChange={(e) => {
              setDegree(Number(e.target.value));
            }}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d} value={d}>
                {romanNumeral(diatonicChord(key, d, seventh), key)?.text ?? String(d)}
              </option>
            ))}
          </select>
        </label>
        <Button
          pressed={!seventh}
          onClick={() => {
            setSeventh(false);
            setInversion((i) => Math.min(i, 2));
          }}
        >
          Triads
        </Button>
        <Button
          pressed={seventh}
          onClick={() => {
            setSeventh(true);
          }}
        >
          Seventh chords
        </Button>
      </div>
      <div className={styles.controls} role="group" aria-label="Figures">
        {options.map((inv) => (
          <Button
            key={inv}
            pressed={inversion === inv}
            onClick={() => {
              setInversion(inv);
              audio.playChord(
                (voiceProgression([diatonicChord(key, degree, seventh, inv)])[0] ?? []).map(
                  pitchToMidi,
                ),
              );
            }}
          >
            {abbreviation(inv)} · {INVERSION_NAMES[inv]}
          </Button>
        ))}
      </div>
      <div className={styles.widgetRow}>
        <LabelledStaff
          key={keyId(key)}
          clef="grand"
          keySignature={key}
          columns={[voiced]}
          under={[analysis ? romanLabel(analysis) : '']}
          width={200}
          label={`${chord.symbol} in ${formatKey(key)}, ${INVERSION_NAMES[inversion] ?? ''}: ${voiced
            .map(formatPitch)
            .join(' ')}`}
        />
        <dl className={styles.facts}>
          <dt>In the bass</dt>
          <dd>
            {formatPitchName(chord.bass)}, the {MEMBER_NAMES[inversion]}
          </dd>
          <dt>Intervals above the bass</dt>
          <dd>{full}</dd>
          <dt>Figures as written</dt>
          <dd>{written === '' ? 'none (5/3 is understood)' : written}</dd>
          <dt>Roman numeral</dt>
          <dd>{analysis ? <RomanNumeral analysis={analysis} /> : '—'}</dd>
        </dl>
      </div>
    </section>
  );
}
