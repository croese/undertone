/**
 * Lesson widget, ch. 31.7–31.8 (M9a–b; PLAN §8: guide-tone voicer). A progression, turnaround or jazz blues in any key,
 * as guide tones alone or in spread or close five-note voicings, with the smoothest voice leading
 * (`engine/jazzVoicing.ts`). Start with the 3rd or the 7th lower and watch the two lines trade places.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { type LowGuide, type VoicingStyle, voiceJazz } from '../../../engine/jazzVoicing';
import { formatPitch, pitchToMidi } from '../../../engine/pitch';
import {
  JAZZ_PROGRESSIONS,
  type JazzProgression,
  progressionChords,
  progressionInfo,
} from '../../../exercises/jazzProgressions';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const STYLES: { id: VoicingStyle; label: string; about: string }[] = [
  {
    id: 'guide',
    label: 'Guide tones',
    about:
      'Only the root, 3rd and 7th. Where the roots fall a 5th or a half step, each guide tone stays or moves by step; between other roots it may move a 3rd.',
  },
  {
    id: 'spread',
    label: 'Spread',
    about:
      'Root, 3rd and 7th at the bottom, the other notes spaced out above them. The whole shape sometimes shifts up, since a 3rd just above a very low root sounds muddy.',
  },
  {
    id: 'close',
    label: 'Close',
    about: 'The root alone in the left hand, four notes packed together in the right.',
  },
];
const IDS = Object.keys(JAZZ_PROGRESSIONS) as JazzProgression[];

export interface JazzVoicingsProps {
  progression?: JazzProgression;
  voicing?: VoicingStyle;
  /** Starting key, e.g. "F-major"; its tonic is used in the progression's own mode. */
  keySig?: string;
}

export function JazzVoicings({
  progression = 'ii-V-I',
  voicing = 'guide',
  keySig = 'C-major',
}: JazzVoicingsProps) {
  const { audio } = useServices();
  const id = useId();
  const [chosen, setChosen] = useState<JazzProgression>(progression);
  const [style, setStyle] = useState<VoicingStyle>(voicing);
  const [low, setLow] = useState<LowGuide>('7th');
  const [majorKey, setMajorKey] = useState(() => keyFromProp(keySig));
  const [minorKey, setMinorKey] = useState(() => keyFromProp('C-minor'));
  const minor = JAZZ_PROGRESSIONS[chosen].mode === 'minor';
  const key = minor ? minorKey : majorKey;

  const voicedFor = (s: VoicingStyle, l: LowGuide, p = chosen, k = key) => {
    const chords = progressionChords(p, k, s !== 'guide');
    return { chords, voiced: voiceJazz(chords, s, l) ?? [] };
  };
  const { chords, voiced } = voicedFor(style, low);
  const play = (v = voiced, p = chosen) => {
    audio.playSteps(
      v.map((x) => x.notes.map(pitchToMidi)),
      progressionInfo(p).chords.map((c) => (p === 'blues' ? 1.6 : 1.2) * (c.bars ?? 1)),
    );
  };
  // A long progression (the blues) on several lines of music, four bars each.
  const lengths = progressionInfo(chosen).rows ?? [chords.length];
  const rows = lengths.map((n, i) => {
    const from = lengths.slice(0, i).reduce((a, b) => a + b, 0);
    return {
      start: from,
      chords: chords.slice(from, from + n),
      voiced: voiced.slice(from, from + n),
    };
  });
  const about = STYLES.find((s) => s.id === style)?.about ?? '';

  return (
    <section className={styles.widget} aria-label="Guide tones and voicings">
      <h3>Try it: voice a progression</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-p`}>Progression</label>
        <select
          id={`${id}-p`}
          value={chosen}
          onChange={(e) => {
            const next = IDS.find((p) => p === e.target.value);
            if (next) setChosen(next);
          }}
        >
          {IDS.map((p) => (
            <option key={p} value={p}>
              {JAZZ_PROGRESSIONS[p].name}
            </option>
          ))}
        </select>
        <KeyPicker
          value={key}
          onChange={minor ? setMinorKey : setMajorKey}
          modes={[minor ? 'minor' : 'major']}
        />
        <Button
          onClick={() => {
            play();
          }}
        >
          ▶ Play
        </Button>
      </div>
      <div className={styles.controls} role="group" aria-label="Voicing">
        {STYLES.map((s) => (
          <Button
            key={s.id}
            pressed={s.id === style}
            onClick={() => {
              setStyle(s.id);
              play(voicedFor(s.id, low).voiced);
            }}
          >
            {s.label}
          </Button>
        ))}
      </div>
      <div className={styles.controls} role="group" aria-label="First chord">
        {(['3rd', '7th'] as const).map((l) => (
          <Button
            key={l}
            pressed={l === low}
            onClick={() => {
              setLow(l);
              play(voicedFor(style, l).voiced);
            }}
          >
            Start with the {l} lower
          </Button>
        ))}
      </div>
      <p className={styles.caption}>{about}</p>
      <div className={styles.tableWrap}>
        {rows.map((row) => (
          <LabelledStaff
            key={row.start}
            clef="grand"
            columns={row.voiced.map((v) => v.notes)}
            under={row.chords.map((c, i) => {
              const v = row.voiced[i];
              return `${c.symbol}\n${v ? v.members.slice(1).join(' ') : ''}`;
            })}
            width={90 + row.chords.length * (row.chords.length > 5 ? 100 : 104)}
            label={row.chords
              .map(
                (c, i) => `${c.symbol}: ${(row.voiced[i]?.notes ?? []).map(formatPitch).join(' ')}`,
              )
              .join('; ')}
          />
        ))}
      </div>
      <p className={styles.caption}>
        {chosen === 'blues' ? 'Four bars a line; the last four chords get half a bar each. ' : ''}
        Under each chord: the numbers of the notes above the root, from the lowest up. Notes below
        middle C are drawn on the bass staff, whichever hand plays them.
      </p>
    </section>
  );
}
