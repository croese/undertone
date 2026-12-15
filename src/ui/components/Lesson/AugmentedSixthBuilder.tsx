/**
 * Lesson widget, ch. 21 (PLAN §8: It/Fr/Ger builder). Build an augmented sixth chord on ♭6̂: the augmented
 * 6th itself (♭6̂ and ♯4̂), then the note that makes it Italian, French or German (and, in major, the
 * enharmonic German with ♯2̂). Hear and see it resolve to V, the German through the cadential six-four. The
 * German sixth sounds exactly like a dominant seventh: the widget plays it that way too, as V⁷ of ♭II
 * (book §21.2–21.7). Degrees are counted from the parallel major, as the book writes them (♭6̂, ♭3̂).
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { AUGMENTED_SIXTHS, makeChord } from '../../../engine/chord';
import { formatKey, keyId, parallelKey } from '../../../engine/key';
import { formatPitch, formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { augmentedSixthChord, parseRoman } from '../../../engine/roman';
import { dominantTendency, voiceProgression } from '../../../engine/voicing';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import { degreeLabel, stepLengths, voicedProgression } from './voicedProgression';
import styles from './Lesson.module.css';

type AugmentedSixthQuality = (typeof AUGMENTED_SIXTHS)[number];

const ITALIAN = { quality: 'it6', numeral: 'It+6', name: 'Italian' } as const;
const TYPES: { quality: AugmentedSixthQuality; numeral: string; name: string }[] = [
  ITALIAN,
  { quality: 'fr6', numeral: 'Fr+6', name: 'French' },
  { quality: 'ger6', numeral: 'Ger+6', name: 'German' },
  { quality: 'enGer6', numeral: 'EnGer+6', name: 'Enharmonic German' },
];

export interface AugmentedSixthBuilderProps {
  /** Starting key, e.g. "C-major". */
  keySig?: string;
}

export function AugmentedSixthBuilder({ keySig }: AugmentedSixthBuilderProps) {
  const { audio } = useServices();
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [chosen, setChosen] = useState<AugmentedSixthQuality>('it6');
  const [asDominant, setAsDominant] = useState(false);
  const minor = key.mode === 'minor';
  const types = TYPES.filter((t) => !(minor && t.quality === 'enGer6'));
  const type = types.find((t) => t.quality === chosen) ?? ITALIAN;
  const german = type.quality === 'ger6' || type.quality === 'enGer6';
  const I = minor ? 'i' : 'I';
  const numeralsFor = (t: (typeof TYPES)[number]) => [
    I,
    t.numeral,
    ...(t.quality === 'ger6' || t.quality === 'enGer6' ? [minor ? 'i6/4' : 'I6/4'] : []),
    'V',
    I,
  ];
  const progression = voicedProgression(numeralsFor(type), key);
  const chord = augmentedSixthChord(key, type.quality);
  const neapolitan = parseRoman('N', key);
  if (!progression || !chord || !neapolitan) return null;
  const major = minor ? parallelKey(key) : key;
  const deg = (t: (typeof chord.tones)[number]) =>
    `${formatPitchName(t)} (${degreeLabel(major, t)})`;
  const [low, ...rest] = chord.tones;
  const sharpFour = chord.tones.at(-1);
  const added = rest.slice(0, -1);
  // The German sixth respelled: ♯4̂ as ♭5̂ makes a dominant seventh on ♭6̂, the V⁷ of ♭II.
  const dominant = makeChord(chord.root, 'dom7');
  const asV7 = voiceProgression([dominant, neapolitan], undefined, [
    dominantTendency(dominant),
    undefined,
  ]);
  const shown = german && asDominant ? asV7 : progression.voiced;
  const labels = german && asDominant ? ['V⁷/♭II', '♭II'] : progression.labels;

  const play = (t = type, dom = asDominant) => {
    const g = t.quality === 'ger6' || t.quality === 'enGer6';
    const p = g && dom ? asV7 : voicedProgression(numeralsFor(t), key)?.voiced;
    if (!p) return;
    audio.playSteps(
      p.map((v) => v.map(pitchToMidi)),
      stepLengths(p.length),
    );
  };

  return (
    <section className={styles.widget} aria-label="Augmented sixth chords">
      <h3>Try it: build an augmented sixth</h3>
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
      <div className={styles.controls} role="group" aria-label="Kind">
        {types.map((t) => (
          <Button
            key={t.quality}
            pressed={t.quality === type.quality}
            onClick={() => {
              setChosen(t.quality);
              setAsDominant(false);
              play(t, false);
            }}
          >
            {t.name} ({t.numeral})
          </Button>
        ))}
        {german && (
          <Button
            pressed={asDominant}
            onClick={() => {
              setAsDominant(!asDominant);
              play(type, !asDominant);
            }}
          >
            Hear it as V⁷ of ♭II
          </Button>
        )}
      </div>
      <div className={styles.widgetRow}>
        <LabelledStaff
          key={`${keyId(key)}-${type.quality}-${String(asDominant)}`}
          clef="grand"
          keySignature={key}
          columns={shown}
          under={labels}
          width={german && !asDominant ? 360 : 300}
          label={`${german && asDominant ? `${dominant.symbol} as V7 of ♭II (${neapolitan.symbol})` : type.numeral} in ${formatKey(key)}: ${shown.map((v) => v.map(formatPitch).join(' ')).join(' | ')}`}
        />
        <ol className={styles.steps} aria-label="How it's built">
          {low && sharpFour && (
            <li>
              {deg(low)} in the bass and {deg(sharpFour)} above it make an augmented 6th. Both lean
              to 5̂: ♭6̂ falls and ♯4̂ rises, out to an octave.
            </li>
          )}
          <li>
            Add {added.map(deg).join(' and ')}: the {type.name} sixth, {chord.symbol} as a
            lead-sheet symbol.
            {type.quality === 'it6' ? ' In four parts, 1̂ is doubled.' : ''}
          </li>
          {german && (
            <li>
              Straight to V, it would make parallel 5ths, so it usually goes through the cadential
              ⁶₄ first.
              {type.quality === 'enGer6'
                ? ' Written with ♯2̂, it rises to 3̂ in I⁶₄: same sound, clearer spelling.'
                : ''}
            </li>
          )}
          {german && (
            <li>
              It sounds just like {dominant.symbol}, a dominant 7th: written{' '}
              {dominant.tones.map(formatPitchName).join(' ')}, that's V⁷ of {neapolitan.symbol}, the
              Neapolitan. Same sound, two ways on.
            </li>
          )}
        </ol>
      </div>
    </section>
  );
}
