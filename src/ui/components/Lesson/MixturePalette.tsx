/**
 * Lesson widget, ch. 19 (PLAN §8: parallel-key borrow palette). In a major key, the chords of the key sit
 * beside the chords it can borrow from its parallel minor (book §19.2–19.3). Pick one to hear it in a short
 * progression, see it on the staff, and read which of its notes come from the minor key, as degrees (♭6̂).
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatKey, isInKey, keyId, parallelKey } from '../../../engine/key';
import { formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { parseRoman, romanNumeral } from '../../../engine/roman';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import { degreeLabel, stepLengths, voicedProgression } from './voicedProgression';
import styles from './Lesson.module.css';

/** Each borrowed chord beside the chord of the major key it replaces (same degree). */
const PAIRS: [own: string, borrowed: string][] = [
  ['ii', 'ii°'],
  ['ii7', 'iiø7'],
  ['iii', '♭III'],
  ['IV', 'iv'],
  ['vi', '♭VI'],
  ['vii°', '♭VII'],
  ['viiø7', 'vii°7'],
];

/** The short progression a chord is heard in: a pre-dominant before V, a 7̂ chord straight home. */
function contextOf(numeral: string): string[] {
  if (/^(vii|♭VII)/.test(numeral)) return ['I', numeral, 'I'];
  return ['I', numeral, 'V', 'I'];
}

export interface MixturePaletteProps {
  /** Starting key, e.g. "C-major" (major keys only). */
  keySig?: string;
}

export function MixturePalette({ keySig }: MixturePaletteProps) {
  const { audio } = useServices();
  const [key, setKey] = useState(() => {
    const k = keyFromProp(keySig);
    return k.mode === 'major' ? k : parallelKey(k);
  });
  const [numeral, setNumeral] = useState('iv');
  const minor = parallelKey(key);
  const progression = voicedProgression(contextOf(numeral), key);
  const chord = parseRoman(numeral, key);
  const analysis = chord ? romanNumeral(chord, key) : null;
  if (!progression || !chord || !analysis) return null;
  const inMinor = romanNumeral(chord, minor);
  const borrowed = chord.tones.filter((t) => !isInKey(t, key));

  const play = (n = numeral) => {
    const p = voicedProgression(contextOf(n), key);
    if (!p) return;
    audio.playSteps(
      p.voiced.map((v) => v.map(pitchToMidi)),
      stepLengths(p.voiced.length),
    );
  };

  return (
    <section className={styles.widget} aria-label="Borrowed chords">
      <h3>Try it: borrow from the parallel minor</h3>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} modes={['major']} />
        <Button
          onClick={() => {
            play();
          }}
        >
          ▶ Play
        </Button>
      </div>
      {(['own', 'borrowed'] as const).map((side) => (
        <div
          key={side}
          className={styles.controls}
          role="group"
          aria-label={
            side === 'own' ? `Chords of ${formatKey(key)}` : `Borrowed from ${formatKey(minor)}`
          }
        >
          <span>{side === 'own' ? `In ${formatKey(key)}:` : `From ${formatKey(minor)}:`}</span>
          {PAIRS.map(([own, other]) => {
            const n = side === 'own' ? own : other;
            const c = parseRoman(n, key);
            return (
              <Button
                key={n}
                pressed={n === numeral}
                onClick={() => {
                  setNumeral(n);
                  play(n);
                }}
              >
                {n} ({c?.symbol})
              </Button>
            );
          })}
        </div>
      ))}
      <div className={styles.widgetRow}>
        <LabelledStaff
          key={`${keyId(key)}-${numeral}`}
          clef="grand"
          keySignature={key}
          columns={progression.voiced}
          under={progression.labels}
          width={320}
          label={`${progression.chords.map((c) => c.analysis.text).join(' – ')} in ${formatKey(key)}: ${progression.text}`}
        />
        <ul className={styles.steps} aria-label="Where it comes from">
          <li>
            {chord.symbol} is <strong>{analysis.text}</strong> in {formatKey(key)}.
          </li>
          {borrowed.length === 0 ? (
            <li>All its notes belong to {formatKey(key)}: it's the key's own chord.</li>
          ) : (
            <>
              <li>
                It's borrowed: in {formatKey(minor)} it's {inMinor?.text ?? chord.symbol}, a chord
                of the key.
              </li>
              <li>
                From {formatKey(minor)}:{' '}
                {borrowed.map((t) => `${formatPitchName(t)} (${degreeLabel(key, t)})`).join(', ')}.
              </li>
            </>
          )}
        </ul>
      </div>
    </section>
  );
}
