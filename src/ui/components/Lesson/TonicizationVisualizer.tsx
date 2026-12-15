/**
 * Lesson widget, ch. 17–18 (PLAN §8: tonicization visualizer). Choose a chord of the key to tonicize and a
 * kind of secondary chord: the widget shows the target as a key of its own for a moment, the secondary
 * chord built in that key (engine `secondaryChord`), the notes it borrows from outside the home key with
 * their degree in the target's key, and the chord resolving to its target on a staff, ready to play.
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import {
  degreeOfLetter,
  formatKey,
  isInKey,
  key as makeKey,
  keyId,
  type KeyContext,
} from '../../../engine/key';
import { formatPitch, formatPitchName, pitchToMidi } from '../../../engine/pitch';
import {
  romanNumeral,
  SECONDARY_TYPES,
  secondaryChord,
  type SecondaryType,
  tonicizable,
  tonicizableDegrees,
} from '../../../engine/roman';
import { voiceSecondaryResolution } from '../../../engine/voicing';
import { romanLabel } from '../../../exercises/generators/harmony';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const HATS = ['1̂', '2̂', '3̂', '4̂', '5̂', '6̂', '7̂'];

const TYPE_NAMES: Record<SecondaryType, string> = {
  V: 'dominant (V)',
  V7: 'dominant seventh (V7)',
  'vii°': 'leading-tone triad (vii°)',
  'vii°7': 'fully diminished seventh (vii°7)',
  viiø7: 'half-diminished seventh (viiø7)',
};

/** The targets this type can tonicize here, where the chord isn't also a diatonic chord of the key. */
function targetsFor(key: KeyContext, type: SecondaryType): number[] {
  return tonicizableDegrees(key).filter((d) => {
    const target = tonicizable(key, d);
    if (!target || (type === 'viiø7' && target.quality !== 'maj')) return false;
    return romanNumeral(secondaryChord(key, d, type), key)?.applied !== undefined;
  });
}

export interface TonicizationVisualizerProps {
  /** Starting key, e.g. "C-major". */
  keySig?: string;
  /** The secondary chords offered, "|"-separated (V, V7, vii°, vii°7, viiø7). Default: V7 and vii°7. */
  types?: string;
}

export function TonicizationVisualizer({
  keySig,
  types = 'V7|vii°7',
}: TonicizationVisualizerProps) {
  const { audio } = useServices();
  const offered = types
    .split('|')
    .map((t) => t.trim())
    .filter((t): t is SecondaryType => (SECONDARY_TYPES as readonly string[]).includes(t));
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [type, setType] = useState<SecondaryType>(offered[0] ?? 'V7');
  const [chosen, setChosen] = useState(5);
  const targets = targetsFor(key, type);
  const target = targets.includes(chosen) ? chosen : (targets[0] ?? 5);
  const targetChord = tonicizable(key, target);
  if (!targetChord) return null;
  const chord = secondaryChord(key, target, type);
  const analysis = romanNumeral(chord, key);
  const targetAnalysis = romanNumeral(targetChord, key);
  const local = makeKey(targetChord.root, targetChord.quality === 'maj' ? 'major' : 'minor');
  const borrowed = chord.tones.filter((t) => !isInKey(t, key));
  const voiced = voiceSecondaryResolution(key, target, chord);
  const pairFor = (d: number) => {
    return tonicizable(key, d)
      ? voiceSecondaryResolution(key, d, secondaryChord(key, d, type))
      : [];
  };
  const numeral = analysis?.text ?? type;
  const targetText = targetAnalysis?.text ?? '';

  const play = (pair = voiced) => {
    audio.playSteps(
      pair.map((v) => v.map(pitchToMidi)),
      [0.9, 1.4],
    );
  };

  return (
    <section className={styles.widget} aria-label="Tonicization">
      <h3>Try it: borrow a dominant</h3>
      <div className={styles.controls}>
        <KeyPicker value={key} onChange={setKey} />
        <Button
          onClick={() => {
            play();
          }}
        >
          ▶ Play
        </Button>
      </div>
      {offered.length > 1 ? (
        <div className={styles.controls} role="group" aria-label="Secondary chord">
          {offered.map((t) => (
            <Button
              key={t}
              pressed={type === t}
              onClick={() => {
                setType(t);
              }}
            >
              {TYPE_NAMES[t]}
            </Button>
          ))}
        </div>
      ) : null}
      <div className={styles.controls} role="group" aria-label="Chord to tonicize">
        {targets.map((d) => {
          const c = tonicizable(key, d);
          const text = c ? (romanNumeral(c, key)?.text ?? '') : '';
          return (
            <Button
              key={d}
              pressed={d === target}
              onClick={() => {
                setChosen(d);
                play(pairFor(d));
              }}
            >
              {text} ({c?.symbol})
            </Button>
          );
        })}
      </div>
      <div className={styles.widgetRow}>
        <LabelledStaff
          key={`${keyId(key)}-${numeral}`}
          clef="grand"
          keySignature={key}
          columns={voiced}
          under={[
            analysis ? romanLabel(analysis) : numeral,
            targetAnalysis ? romanLabel(targetAnalysis) : targetText,
          ]}
          width={260}
          label={`${numeral} to ${targetText} in ${formatKey(key)}: ${voiced
            .map((v) => v.map(formatPitch).join(' '))
            .join(' | ')}`}
        />
        <ol className={styles.steps} aria-label="How it's built">
          <li>
            In {formatKey(key)}, {targetChord.symbol} is {targetText}.
          </li>
          <li>Treat it as a tonic for a moment: the key of {formatKey(local)}.</li>
          <li>
            The {TYPE_NAMES[type]} of that key is {chord.symbol}: {type} in {formatKey(local)}.
          </li>
          <li>
            So in {formatKey(key)}, {chord.symbol} is <strong>{numeral}</strong>, and it leads to{' '}
            {targetText}.
          </li>
          <li>
            {borrowed.length === 0
              ? `It has no note from outside ${formatKey(key)}.`
              : `From outside ${formatKey(key)}: ${borrowed
                  .map(
                    (t) =>
                      `${formatPitchName(t)} (${HATS[degreeOfLetter(local, t.letter) - 1] ?? ''} of ${formatKey(local)})`,
                  )
                  .join(', ')}.`}
          </li>
        </ol>
      </div>
    </section>
  );
}
