/**
 * Lesson widget, ch. 7.4 (PLAN §8: cadence player). Pick a key and a cadence; a short phrase ending in
 * it appears on the grand staff with its Roman numerals, voiced in four parts (engine `voiceProgression`,
 * the same voicing the cadence drill uses), and plays.
 *
 * Phrases: PAC I–IV–V–I with the tonic on top; IAC the same with the 3rd on top; HC I–IV–V; PC I–IV–I;
 * DC I–IV–V–vi (in minor i, iv, V, VI).
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatKey, keyId, type KeyContext } from '../../../engine/key';
import { formatPitch, type PitchName, pitchToMidi } from '../../../engine/pitch';
import { diatonicChord, romanNumeral } from '../../../engine/roman';
import { voiceProgression } from '../../../engine/voicing';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

type Cadence = 'pac' | 'iac' | 'hc' | 'pc' | 'dc';

const CADENCES: Record<Cadence, { name: string; degrees: number[]; about: string }> = {
  pac: {
    name: 'Perfect authentic (PAC)',
    degrees: [1, 4, 5, 1],
    about: 'V to I, both in root position, with the tonic on top: the most final ending.',
  },
  iac: {
    name: 'Imperfect authentic (IAC)',
    degrees: [1, 4, 5, 1],
    about: 'V to I again, but the top note is the 3rd, not the tonic: final, but less so.',
  },
  hc: {
    name: 'Half (HC)',
    degrees: [1, 4, 5],
    about: 'The phrase stops on V: it sounds like a question, waiting to go on.',
  },
  pc: {
    name: 'Plagal (PC)',
    degrees: [1, 4, 1],
    about: 'IV to I, the "amen" at the end of a hymn: soft and settled.',
  },
  dc: {
    name: 'Deceptive (DC)',
    degrees: [1, 4, 5, 6],
    about: 'V sets up I, but vi comes instead: a surprise that keeps the music going.',
  },
};

function isCadence(c: string): c is Cadence {
  return c in CADENCES;
}

/** The note on top of the last chord, where the cadence's name depends on it. */
function topNote(cadence: Cadence, key: KeyContext): PitchName | undefined {
  const tonicChord = diatonicChord(key, 1);
  if (cadence === 'pac') return key.tonic;
  if (cadence === 'iac') return tonicChord.tones[1];
  return undefined;
}

export interface CadencePlayerProps {
  /** Starting key, e.g. "C-major". */
  keySig?: string;
  /** Cadences offered, "|"-separated: pac, iac, hc, pc, dc (all by default). */
  types?: string;
}

export function CadencePlayer({ keySig, types = 'pac|iac|hc|pc|dc' }: CadencePlayerProps) {
  const { audio } = useServices();
  const offered = types
    .split('|')
    .map((t) => t.trim())
    .filter(isCadence);
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [cadence, setCadence] = useState<Cadence>(offered[0] ?? 'pac');
  const info = CADENCES[cadence];
  const chords = info.degrees.map((d) => diatonicChord(key, d));
  const voiced = voiceProgression(chords, topNote(cadence, key));
  const numerals = chords.map((c) => romanNumeral(c, key)?.text ?? '?');

  return (
    <section className={styles.widget} aria-label="Cadence player">
      <h3>Try it: hear the cadences</h3>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} />
        <Button
          onClick={() => {
            audio.playSteps(
              voiced.map((c) => c.map(pitchToMidi)),
              0.9,
            );
          }}
        >
          ▶ Play
        </Button>
      </div>
      <div className={styles.controls} role="group" aria-label="Cadence">
        {offered.map((c) => (
          <Button
            key={c}
            pressed={cadence === c}
            onClick={() => {
              setCadence(c);
            }}
          >
            {CADENCES[c].name}
          </Button>
        ))}
      </div>
      <LabelledStaff
        key={keyId(key)}
        clef="grand"
        keySignature={key}
        columns={voiced}
        under={numerals}
        width={320}
        label={`${info.name} in ${formatKey(key)}: ${numerals.join(' – ')}; ${voiced
          .map((c) => c.map(formatPitch).join(' '))
          .join(' | ')}`}
      />
      <p className={styles.caption} role="status">
        {formatKey(key)}, {numerals.join(' – ')}: {info.about}
      </p>
    </section>
  );
}
