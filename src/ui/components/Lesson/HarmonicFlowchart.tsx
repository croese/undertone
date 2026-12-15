/**
 * Lesson widget, ch. 9.4 (PLAN §8: harmonic flowchart). The diatonic chords of a key in four columns by
 * function: tonic → tonic prolongation → pre-dominant → dominant → back to tonic. Click chords to build a
 * path: after each one, the chords the flowchart usually goes to next stay lit and the rest dim, and a step
 * against the flow is explained (engine `flowchartIssue`). The path is shown on a staff and can be played.
 * In minor, the subtonic VII joins the tonic prolongations: it leads to III.
 */
import { useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatKey, keyId, type KeyContext } from '../../../engine/key';
import { formatPitch, pitchToMidi } from '../../../engine/pitch';
import {
  FUNCTION_NAMES,
  flowchartIssue,
  type HarmonicFunction,
  type ProgressionChord,
} from '../../../engine/progression';
import { diatonicChord, parseRoman, romanNumeral } from '../../../engine/roman';
import { voiceProgression } from '../../../engine/voicing';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

const COLUMNS: { fn: HarmonicFunction; degrees: number[] }[] = [
  { fn: 'tonic', degrees: [1] },
  { fn: 'tonicProlongation', degrees: [3, 6] },
  { fn: 'predominant', degrees: [4, 2] },
  { fn: 'dominant', degrees: [5, 7] },
];

const MAX_PATH = 8;

function columnsFor(key: KeyContext) {
  const entry = (chord: ProgressionChord['chord'] | null): ProgressionChord | null => {
    const analysis = chord && romanNumeral(chord, key);
    return chord && analysis ? { text: analysis.text, chord, analysis, beats: 1, key } : null;
  };
  return COLUMNS.map(({ fn, degrees }) => {
    const chords = degrees.map((d) => entry(diatonicChord(key, d)));
    if (fn === 'tonicProlongation' && key.mode === 'minor')
      chords.push(entry(parseRoman('VII', key)));
    return { fn, chords: chords.filter((c): c is ProgressionChord => c !== null) };
  });
}

export interface HarmonicFlowchartProps {
  /** Starting key, e.g. "C-major". */
  keySig?: string;
}

export function HarmonicFlowchart({ keySig }: HarmonicFlowchartProps) {
  const { audio } = useServices();
  const [key, setKey] = useState(() => keyFromProp(keySig));
  const [path, setPath] = useState<ProgressionChord[]>([]);
  const [note, setNote] = useState('');
  const columns = columnsFor(key);
  const last = path.at(-1);
  const voiced = voiceProgression(path.map((c) => c.chord));

  const choose = (c: ProgressionChord) => {
    const issue = last ? flowchartIssue(last.analysis, c.analysis) : null;
    setNote(issue ?? '');
    setPath((p) => [...p, c].slice(-MAX_PATH));
    audio.playChord(voiceProgression([c.chord])[0]?.map(pitchToMidi) ?? []);
  };

  return (
    <section className={styles.widget} aria-label="Harmonic flowchart">
      <h3>Try it: follow the flowchart</h3>
      <div className={styles.controls}>
        <KeyPicker
          value={key}
          onChange={(k) => {
            setKey(k);
            setPath([]);
            setNote('');
          }}
        />
        <Button
          disabled={path.length === 0}
          onClick={() => {
            audio.playSteps(
              voiced.map((v) => v.map(pitchToMidi)),
              0.9,
            );
          }}
        >
          ▶ Play the path
        </Button>
        <Button
          disabled={path.length === 0}
          onClick={() => {
            setPath([]);
            setNote('');
          }}
        >
          Start again
        </Button>
      </div>
      <div className={styles.flowchart}>
        {columns.map(({ fn, chords }, i) => (
          <div key={fn} className={styles.flowColumn} role="group" aria-label={FUNCTION_NAMES[fn]}>
            <span className={styles.flowName}>
              {FUNCTION_NAMES[fn]}
              {i < columns.length - 1 ? <span aria-hidden="true"> →</span> : null}
            </span>
            {chords.map((c) => {
              const usual = !last || flowchartIssue(last.analysis, c.analysis) === null;
              return (
                <Button
                  key={c.text}
                  className={usual ? undefined : styles.dim}
                  aria-label={usual ? c.text : `${c.text} (against the flow)`}
                  onClick={() => {
                    choose(c);
                  }}
                >
                  {c.text}
                </Button>
              );
            })}
          </div>
        ))}
      </div>
      <p className={styles.caption} role="status">
        {path.length === 0
          ? 'Start on the tonic, then choose the next chord. Chords that usually come next stay lit.'
          : `${path.map((c) => c.text).join(' – ')}${note ? `. ${note}` : ''}`}
      </p>
      {path.length > 0 ? (
        <LabelledStaff
          key={keyId(key)}
          clef="grand"
          keySignature={key}
          columns={voiced}
          under={path.map((c) => c.text)}
          width={Math.max(240, 100 + 64 * path.length)}
          label={`${path.map((c) => c.text).join(' – ')} in ${formatKey(key)}: ${voiced
            .map((v) => v.map(formatPitch).join(' '))
            .join(' | ')}`}
        />
      ) : null}
    </section>
  );
}
