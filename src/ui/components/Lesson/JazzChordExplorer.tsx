/**
 * Lesson widget, ch. 31 (M9a; PLAN §8: chord-symbol parser). Type a jazz chord symbol, or pick one from the book's
 * list, and see what each part of it asks for: the notes on a staff, each with its number, and where the usual
 * spelling differs from the rule (♯9 written as ♭10). A symbol it can't read gets a reason.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import {
  JAZZ_FAMILIES,
  type JazzChord,
  memberName,
  memberWords,
  parseJazzSymbol,
  stackJazzChord,
} from '../../../engine/jazz';
import { formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

export interface JazzChordExplorerProps {
  /** The symbol it starts with. */
  start?: string;
  /** Families to offer buttons for, "|"-separated ids of `JAZZ_FAMILIES`; default all. */
  families?: string;
}

function read(text: string): { chord: JazzChord } | { error: string } {
  try {
    return { chord: parseJazzSymbol(text) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'I can’t read that symbol.' };
  }
}

export function JazzChordExplorer({ start = 'C9', families }: JazzChordExplorerProps) {
  const { audio } = useServices();
  const id = useId();
  const offered = families
    ? JAZZ_FAMILIES.filter((f) => families.split('|').includes(f.id))
    : JAZZ_FAMILIES;
  const [text, setText] = useState(start);
  // The last chord that could be read stays on the staff while you type.
  const [last, setLast] = useState(() => parseJazzSymbol(start));
  const result = read(text);
  const chord = 'chord' in result ? result.chord : last;
  const notes = chord.members
    .map((m, i) => ({ m, i, pitch: stackJazzChord(chord, 4)[i] }))
    .flatMap((n) => (n.pitch ? [{ ...n, pitch: n.pitch }] : []));
  const sorted = notes.map((n) => n.pitch).sort((a, b) => pitchToMidi(a) - pitchToMidi(b));

  const show = (next: string, sound = false) => {
    setText(next);
    const r = read(next);
    if (!('chord' in r)) return;
    setLast(r.chord);
    if (sound) audio.playSteps([stackJazzChord(r.chord, 4).map(pitchToMidi)], 1.5);
  };

  return (
    <section className={styles.widget} aria-label="Jazz chord symbols">
      <h3>Try it: read a chord symbol</h3>
      <div className={styles.controls}>
        <label htmlFor={`${id}-symbol`}>Symbol</label>
        <input
          id={`${id}-symbol`}
          value={text}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={'error' in result}
          aria-describedby={`${id}-help`}
          onChange={(e) => {
            show(e.target.value);
          }}
        />
        <Button
          onClick={() => {
            audio.playSteps([sorted.map(pitchToMidi)], 1.5);
          }}
        >
          ▶ Together
        </Button>
        <Button
          onClick={() => {
            audio.playSteps(
              sorted.map((p) => [pitchToMidi(p)]),
              0.4,
            );
          }}
        >
          ▶ One by one
        </Button>
      </div>
      <p id={`${id}-help`} className={styles.caption} role="status">
        {'error' in result
          ? result.error
          : `Read as ${chord.symbol}. Type # and b for ♯ and ♭, maj for Δ, – or m for minor.`}
      </p>
      {offered.map((f) => (
        <div key={f.id} className={styles.controls} role="group" aria-label={f.name}>
          <span>{f.name}</span>
          {f.suffixes.map((s) => (
            <Button
              key={s}
              pressed={chord.suffix === s}
              onClick={() => {
                show(formatPitchName(chord.root) + s, true);
              }}
            >
              {formatPitchName(chord.root) + s}
            </Button>
          ))}
        </div>
      ))}
      <div className={styles.widgetRow}>
        <LabelledStaff
          clef="treble"
          columns={[sorted]}
          under={[chord.symbol]}
          width={200}
          label={chord.symbol}
        />
        <div className={styles.tableWrap}>
          <table className={styles.compare}>
            <caption className="visually-hidden">The notes of {chord.symbol}</caption>
            <thead>
              <tr>
                <th scope="col">Number</th>
                <th scope="col">Member</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {notes.map(({ m, i }) => {
                const [rule, usual] = [chord.tones[i], chord.shown[i]].map((p) =>
                  p ? formatPitchName(p) : '',
                );
                return (
                  <tr key={memberName(m)}>
                    <td>{memberName(m)}</td>
                    <td>{memberWords(m)}</td>
                    <td>
                      {usual}
                      {rule === usual ? '' : ` (strictly ${rule ?? ''})`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
