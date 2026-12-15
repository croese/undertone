/**
 * Lesson widget, ch. 20 (PLAN §8: N6 in context). The Neapolitan sixth beside the pre-dominant it colours:
 * pick ii⁶ (ii°⁶ in minor), iv or N⁶, on to V straight or through the cadential six-four, and hear and see the
 * cadence. For N⁶ it spells out how the chord is built and where ♭2̂ goes (book §20.1–20.2).
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { degreeNote, formatKey, keyId } from '../../../engine/key';
import { formatPitchName, pitchToMidi, samePitchName } from '../../../engine/pitch';
import { parseRoman } from '../../../engine/roman';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import { degreeLabel, stepLengths, voicedProgression } from './voicedProgression';
import styles from './Lesson.module.css';

export interface NeapolitanExplorerProps {
  /** Starting key, e.g. "A-minor". */
  keySig?: string;
}

export function NeapolitanExplorer({ keySig = 'A-minor' }: NeapolitanExplorerProps) {
  const { audio } = useServices();
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [choice, setChoice] = useState<'ii' | 'iv' | 'N'>('N');
  const [sixFour, setSixFour] = useState(false);
  const minor = key.mode === 'minor';
  const I = minor ? 'i' : 'I';
  const numerals = { ii: minor ? 'ii°6' : 'ii6', iv: minor ? 'iv' : 'IV', N: 'N6' };
  const numeralsFor = (c: typeof choice, through: boolean) => [
    I,
    numerals[c],
    ...(through ? [minor ? 'i6/4' : 'I6/4'] : []),
    'V',
    I,
  ];
  const progression = voicedProgression(numeralsFor(choice, sixFour), key);
  const n6 = parseRoman('N6', key);
  if (!progression || !n6) return null;
  const flat2 = n6.root;
  const own = parseRoman(numerals[choice], key);
  const leading = degreeNote(key, 7, true);

  const play = (c = choice, through = sixFour) => {
    const p = voicedProgression(numeralsFor(c, through), key);
    if (!p) return;
    audio.playSteps(
      p.voiced.map((v) => v.map(pitchToMidi)),
      stepLengths(p.voiced.length),
    );
  };

  return (
    <section className={styles.widget} aria-label="The Neapolitan sixth">
      <h3>Try it: the Neapolitan in a cadence</h3>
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
      <div className={styles.controls} role="group" aria-label="Pre-dominant">
        {(['ii', 'iv', 'N'] as const).map((c) => (
          <Button
            key={c}
            pressed={c === choice}
            onClick={() => {
              setChoice(c);
              play(c);
            }}
          >
            {numerals[c]} ({parseRoman(numerals[c], key)?.symbol})
          </Button>
        ))}
        <Button
          pressed={sixFour}
          onClick={() => {
            setSixFour(!sixFour);
            play(choice, !sixFour);
          }}
        >
          Through the cadential ⁶₄
        </Button>
      </div>
      <div className={styles.widgetRow}>
        <LabelledStaff
          key={`${keyId(key)}-${choice}-${String(sixFour)}`}
          clef="grand"
          keySignature={key}
          columns={progression.voiced}
          under={progression.labels}
          width={340}
          label={`${progression.chords.map((c) => c.analysis.text).join(' – ')} in ${formatKey(key)}: ${progression.text}`}
        />
        <ul className={styles.steps} aria-label="How it's built">
          {choice === 'N' ? (
            <>
              <li>
                N⁶ is a major triad on {formatPitchName(flat2)} ({degreeLabel(key, flat2)}):{' '}
                {n6.tones.map(formatPitchName).join(' ')}, also written ♭II⁶.
              </li>
              <li>
                In first inversion, with {formatPitchName(n6.bass)} ({degreeLabel(key, n6.bass)}) in
                the bass, doubled, it does a pre-dominant's job.
              </li>
              <li>
                {formatPitchName(flat2)} falls to the leading tone, {formatPitchName(leading)}: a
                diminished 3rd{sixFour ? ', here through 1̂ in the six-four chord' : ''}.
              </li>
            </>
          ) : (
            <li>
              {numerals[choice]} is the key's own pre-dominant. N⁶ keeps its bass,{' '}
              {formatPitchName(n6.bass)}, and brings in{' '}
              {n6.tones
                .filter((t) => !own?.tones.some((o) => samePitchName(o, t)))
                .map((t) => `${formatPitchName(t)} (${degreeLabel(key, t)})`)
                .join(' and ')}
              .
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
