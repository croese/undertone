/**
 * Progression builder and player (book ch. 9 and 17–18, PLAN §9 M6): build a progression three ways,
 * see it voiced on a grand staff with its Roman numerals and functions, hear it, and save it as MIDI.
 *
 * - Type numerals in the text field: "I vi ii6 V7 I", "V7/V:2" for two beats (engine `parseProgression`).
 * - Choose chords from the palette (engine `progressionPalette`). After the last chord, the palette marks
 *   the chords the harmonic flowchart usually goes to next (engine `flowchartIssue`).
 * - Play a chord on a MIDI keyboard or the on-screen piano and add it: it's named as the Live Namer names
 *   it (engine `nameNotes`). With "add as I play", each chord goes in when you let go.
 *
 * - Change key on the way (M6c, book ch. 22): a key label ("G:", "f♯:") puts the chords after it in that key,
 *   and `vi=ii` right after the label is a pivot chord. The palette and played chords follow the last
 *   chord's key; the flowchart is checked across a pivot from its old-key reading, and not across a direct
 *   change of key.
 *
 * The text is the one source of truth: buttons and played chords add to it, and removing a chord rewrites
 * it (engine `formatProgression`). So the progression keeps its numerals when the key changes, and moves
 * to the new key (chords after a key label stay in theirs).
 * Voicing is the four-part `voiceAnalysed` (chromatic chords resolve their tendency tones); MIDI export keeps that voicing and each
 * chord's length at the chosen tempo.
 */
import { useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useServices } from '../../../app/useServices';
import { formatKey, keyId, type KeyContext, parseKeyId, sameKey } from '../../../engine/key';
import { nameNotes } from '../../../engine/namer';
import { formatPitch, pitchToMidi } from '../../../engine/pitch';
import {
  changesKey,
  FUNCTION_NAMES,
  flowchartIssue,
  formatProgression,
  voiceAnalysed,
  harmonicFunction,
  isCadentialSixFour,
  parseProgression,
  type ProgressionChord,
  progressionPalette,
} from '../../../engine/progression';
import { voiceProgression } from '../../../engine/voicing';
import { stepsToNotes } from '../../../io/midi/midiFile';
import { useInputStore } from '../../../state/inputStore';
import { Button } from '../Button';
import { LabelledStaff } from '../Lesson/LabelledStaff';
import { chordLabels } from '../Lesson/voicedProgression';
import { MidiExport } from '../MidiExport/MidiExport';
import { RomanNumeral } from '../RomanNumeral/RomanNumeral';
import styles from './ProgressionBuilder.module.css';

const MIN_BPM = 40;
const MAX_BPM = 200;

const appendTo = (text: string, chord: string) =>
  text.trim() === '' ? chord : `${text.trimEnd()} ${chord}`;

const isSubset = (a: readonly number[], b: readonly number[]) => a.every((n) => b.includes(n));

export interface ProgressionBuilderProps {
  keyContext: KeyContext;
  /** The progression to start with. */
  initial?: string;
}

export function ProgressionBuilder({
  keyContext,
  initial = 'I vi ii6 V7 I',
}: ProgressionBuilderProps) {
  const { audio } = useServices();
  const [text, setText] = useState(initial);
  const [bpm, setBpm] = useState(90);
  const [addAsPlayed, setAddAsPlayed] = useState(false);
  const [status, setStatus] = useState('');
  const stopRef = useRef<(() => void) | null>(null);

  const parsed = useMemo(() => parseProgression(text, keyContext), [text, keyContext]);
  // While the text has a mistake, the staff keeps the last progression that read.
  const [lastGood, setLastGood] = useState<ProgressionChord[]>([]);
  const chords = parsed.ok ? parsed.chords : lastGood;
  if (parsed.ok && parsed.chords !== lastGood) setLastGood(parsed.chords);

  const last = chords.at(-1);
  // After a change of key, chords are added (and played chords named) in the new key.
  const currentKeyId = keyId(last?.key ?? keyContext);
  const currentKey = useMemo(() => parseKeyId(currentKeyId), [currentKeyId]);
  const palette = useMemo(() => progressionPalette(currentKey), [currentKey]);
  const voiced = useMemo(() => voiceAnalysed(chords), [chords]);
  const steps = voiced.map((v) => v.map(pitchToMidi));
  const lengths = chords.map((c) => (c.beats * 60) / bpm);
  // I goes anywhere (book §9.4.1): marking every chord would say nothing. The cadential I⁶₄ goes to V.
  const fromTonic =
    last !== undefined &&
    last.analysis.degree === 1 &&
    last.analysis.applied === undefined &&
    !isCadentialSixFour(last.analysis);
  const keyName = formatKey(currentKey);
  const modulates = changesKey(chords);

  const add = (chord: string) => {
    setText((t) => appendTo(t, chord));
  };
  const rewrite = (next: ProgressionChord[]) => {
    setText(formatProgression(next, keyContext));
  };

  // Played chords: the notes held when the last key went down (letting go one key at a time doesn't
  // shrink the chord; pressing keys after all were up starts a new one). With "add as I play", the chord goes in when every key is up.
  const { sounding, latched } = useInputStore(
    useShallow((s) => ({ sounding: s.sounding, latched: s.latched })),
  );
  const notes = useMemo(
    () => [...new Set([...sounding, ...latched])].sort((a, b) => a - b),
    [sounding, latched],
  );
  const [held, setHeld] = useState<number[]>([]);
  const [prevNotes, setPrevNotes] = useState(notes);
  if (notes !== prevNotes) {
    setPrevNotes(notes);
    if (notes.length > 0 && (prevNotes.length === 0 || !isSubset(notes, held))) setHeld(notes);
    if (notes.length === 0 && addAsPlayed && held.length >= 3) addPlayed(held);
  }
  const heldName = useMemo(() => nameNotes(held, currentKey), [held, currentKey]);

  function addPlayed(midis: readonly number[]) {
    const result = nameNotes([...midis], currentKey);
    if (result.kind === 'chord' && result.best.roman) {
      add(result.best.roman.text);
      setStatus(`Added ${result.best.roman.text} (${result.best.chord.symbol}).`);
    } else {
      const spelled = result.kind === 'empty' ? '' : result.pitches.map(formatPitch).join(' ');
      setStatus(`${spelled} has no Roman numeral in ${keyName}, so it wasn't added.`);
    }
  }

  const play = () => {
    stopRef.current?.();
    stopRef.current = audio.playSteps(steps, lengths);
  };

  const issues = chords
    .slice(1)
    .map((c, i) => {
      const prev = chords[i];
      if (!prev) return null;
      // Across a pivot, the flowchart goes on from the pivot's reading in the old key; a direct change
      // of key (no pivot) starts the flowchart again.
      if (c.pivot) return flowchartIssue(prev.analysis, c.pivot.analysis);
      return sameKey(prev.key, c.key) ? flowchartIssue(prev.analysis, c.analysis) : null;
    })
    .filter((m): m is string => m !== null);

  const firstKey = chords[0]?.key ?? keyContext;
  const title = modulates
    ? `${formatProgression(chords, firstKey)} (${formatKey(firstKey)} to ${keyName})`
    : `${formatProgression(chords, keyContext)} in ${keyName}`;

  return (
    <div className={styles.builder}>
      <div className={styles.field}>
        <label htmlFor="progression-text">Progression</label>
        <input
          id="progression-text"
          type="text"
          value={text}
          spellCheck={false}
          autoComplete="off"
          aria-describedby="progression-help progression-error"
          aria-invalid={!parsed.ok}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <p id="progression-help" className={styles.muted}>
          Roman numerals with spaces between them: <code>I vi ii6 V7 I</code>. Figures go after the
          numeral (<code>V6/5</code>, <code>I6/4</code>), the chord it tonicizes after a slash (
          <code>V7/V</code>), and a length in beats after a colon (<code>V7:2</code>). To change
          key, write the new key (minor in lower case) and a colon: <code>C: I IV G: V7 I</code>. A
          pivot chord goes right after it, old numeral = new: <code>C: I G: vi=ii V7 I</code>.
        </p>
        <p id="progression-error" className={styles.error} role="alert">
          {parsed.ok ? '' : parsed.error}
        </p>
      </div>

      <div className={styles.row}>
        <Button variant="primary" onClick={play} disabled={chords.length === 0}>
          ▶ Play
        </Button>
        <Button
          onClick={() => {
            stopRef.current?.();
            stopRef.current = null;
          }}
        >
          ■ Stop
        </Button>
        <label className={styles.tempo}>
          Tempo{' '}
          <input
            type="number"
            min={MIN_BPM}
            max={MAX_BPM}
            value={bpm}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= MIN_BPM && n <= MAX_BPM) setBpm(n);
            }}
          />{' '}
          bpm
        </label>
        <MidiExport
          title={title}
          notes={() => stepsToNotes(steps, lengths)}
          bpm={bpm}
          disabled={chords.length === 0}
        />
        <Button
          onClick={() => {
            rewrite(chords.slice(0, -1));
          }}
          disabled={chords.length === 0}
        >
          Remove last
        </Button>
        <Button
          onClick={() => {
            setText('');
          }}
          disabled={text === ''}
        >
          Clear
        </Button>
      </div>

      {chords.length > 0 ? (
        <div className={styles.staff}>
          <LabelledStaff
            key={keyId(keyContext)}
            clef="grand"
            keySignature={keyContext}
            columns={voiced}
            under={chordLabels(chords)}
            width={Math.max(320, 110 + 64 * chords.length)}
            label={`${title}: ${voiced.map((v) => v.map(formatPitch).join(' ')).join(' | ')}`}
          />
        </div>
      ) : (
        <p className={styles.muted}>Add a chord to start.</p>
      )}

      {chords.length > 0 ? (
        <ol className={styles.chords} aria-label="Chords">
          {chords.map((c, i) => {
            const fn = harmonicFunction(c.analysis, chords[i + 1]?.analysis);
            return (
              <li key={i} className={styles.chord} data-function={fn ?? undefined}>
                <button
                  type="button"
                  className={styles.chordPlay}
                  aria-label={`Play ${c.analysis.text}`}
                  onClick={() => {
                    audio.playChord(steps[i] ?? []);
                  }}
                >
                  <span className={styles.numeral}>
                    <RomanNumeral analysis={c.analysis} />
                  </span>
                  <span>{c.chord.symbol}</span>
                  {modulates && (i === 0 || !sameKey(chords[i - 1]?.key ?? c.key, c.key)) ? (
                    <span className={styles.muted}>
                      {c.pivot
                        ? `pivot: ${c.pivot.analysis.text} in ${formatKey(c.pivot.key)} = ${c.analysis.text} in ${formatKey(c.key)}`
                        : `in ${formatKey(c.key)}`}
                    </span>
                  ) : null}
                  <span className={styles.muted}>{fn ? FUNCTION_NAMES[fn] : 'no function'}</span>
                  {c.beats !== 1 ? <span className={styles.muted}>{c.beats} beats</span> : null}
                </button>
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove ${c.analysis.text} (chord ${String(i + 1)})`}
                  onClick={() => {
                    rewrite(chords.filter((_, j) => j !== i));
                  }}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {chords.length > 1 ? (
        <div aria-live="polite" data-testid="flow">
          {issues.length === 0 ? (
            <p className={styles.ok}>Every step follows the harmonic flowchart.</p>
          ) : (
            <ul className={styles.issues}>
              {issues.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <section aria-labelledby="palette-h" className={styles.palette}>
        <h3 id="palette-h">Add a chord{modulates ? ` in ${keyName}` : ''}</h3>
        {last && fromTonic ? (
          <p className={styles.muted}>After the tonic, the flowchart can go to any chord.</p>
        ) : last ? (
          <p className={styles.muted}>
            <span className={styles.usualKey} aria-hidden="true" /> Marked: where the flowchart
            usually goes after {last.analysis.text}.
          </p>
        ) : null}
        {palette.map((g) => (
          <div key={g.name} role="group" aria-label={g.name} className={styles.group}>
            <span className={styles.groupName}>{g.name}</span>
            {g.chords.map((c) => {
              // A chord repeated is never against the flow, but it isn't worth pointing out.
              const usual =
                last !== undefined &&
                !fromTonic &&
                c.text !== last.analysis.text &&
                flowchartIssue(last.analysis, c.analysis) === null;
              return (
                <Button
                  key={c.text}
                  className={usual ? styles.usual : undefined}
                  aria-label={usual ? `${c.text} (usual next)` : undefined}
                  onClick={() => {
                    add(c.text);
                    audio.playChord(voiceProgression([c.chord])[0]?.map(pitchToMidi) ?? []);
                  }}
                >
                  {c.text}
                </Button>
              );
            })}
          </div>
        ))}
      </section>

      <section aria-labelledby="played-h" className={styles.palette}>
        <h3 id="played-h">Play a chord in</h3>
        <p className={styles.muted}>
          Play a chord on your keyboard or the on-screen piano, then add it. It's named in {keyName}
          , as the Live Namer names it.
        </p>
        <div className={styles.row}>
          <Button
            disabled={held.length === 0}
            onClick={() => {
              addPlayed(held);
            }}
          >
            {heldName.kind === 'chord' && heldName.best.roman
              ? `Add ${heldName.best.roman.text}`
              : 'Add the chord you played'}
          </Button>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={addAsPlayed}
              onChange={(e) => {
                setAddAsPlayed(e.target.checked);
              }}
            />{' '}
            Add each chord as I let go
          </label>
        </div>
        <p role="status" className={styles.muted}>
          {status}
        </p>
      </section>
    </div>
  );
}
