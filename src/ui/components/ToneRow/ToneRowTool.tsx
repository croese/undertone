/**
 * The tone-row tool (book ch. 34, M9d): type a row, play one in, or draw one at random, then see and hear any of its 48
 * forms, its matrix (choose a form from its edges) and what its groups of 3, 4 or 6 notes have in common. Lessons `show`
 * the parts they've reached; the Sandbox shows them all. All the theory is in `engine/toneRow.ts`.
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatPitch, formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { formatPrime, setClassOf, spellPcs } from '../../../engine/setTheory';
import {
  findRowProperties,
  formatForm,
  isRow,
  ownForm,
  readRow,
  ROW_KIND_NAMES,
  ROW_KINDS,
  type RowForm,
  rowForm,
  rowMatrix,
  rowSegments,
} from '../../../engine/toneRow';
import { createRng, randomSeed, shuffle } from '../../../exercises/framework/rng';
import { rowPitches } from '../../../exercises/rows';
import { stepsToNotes } from '../../../io/midi/midiFile';
import { Button } from '../Button';
import { LabelledStaff } from '../Lesson/LabelledStaff';
import { MidiExport } from '../MidiExport/MidiExport';
import setStyles from '../SetTheory/SetTheory.module.css';
import { ROW_PARTS, type RowPart } from './rowParts';
import styles from './ToneRow.module.css';

const ALL = Array.from({ length: 12 }, (_, i) => i);
const NOTE_SECONDS = 0.4;
const noteName = (pc: number) => spellPcs([pc]).map(formatPitchName).join('');

/** Collects a row from played notes: each new pitch class joins, and the twelfth completes it. */
function usePlayedRow(on: boolean, onRow: (row: number[]) => void) {
  const { midi } = useServices();
  const [state, setState] = useState<{ played: number[]; repeated: number | null }>({
    played: [],
    repeated: null,
  });
  useEffect(() => {
    if (!on) return;
    let played: number[] = [];
    return midi.subscribe((event) => {
      if (event.type !== 'noteOn') return;
      const pc = event.midi % 12;
      const repeated = played.includes(pc) ? pc : null;
      if (repeated === null) played = [...played, pc];
      if (isRow(played)) {
        onRow(played);
        played = [];
      }
      setState({ played, repeated });
    });
    // `onRow` only sets state, so the first one serves for the whole recording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [midi, on]);
  const restart = () => {
    setState({ played: [], repeated: null });
  };
  return { ...state, restart };
}

export function ToneRowTool({
  start,
  show = ROW_PARTS,
  form: startForm,
}: {
  start: readonly number[];
  show?: readonly RowPart[];
  form?: RowForm;
}) {
  const { audio } = useServices();
  const id = useId();
  const [row, setRow] = useState<number[]>([...start]);
  const [text, setText] = useState<string | null>(null);
  const [form, setForm] = useState<RowForm>(startForm ?? ownForm(start));
  const [playing, setPlaying] = useState(false);
  const choose = (next: number[]) => {
    setRow(next);
    setText(null);
    setForm(ownForm(next));
    setPlaying(false);
  };
  const { played, repeated, restart } = usePlayedRow(playing, choose);
  const read = text === null ? null : readRow(text);
  const problem = read && 'problem' in read ? read.problem : null;
  const has = (part: RowPart) => show.includes(part);
  const ready = !problem && !playing;

  return (
    <>
      <div className={styles.controls}>
        <label htmlFor={`${id}-row`}>Row</label>
        <input
          id={`${id}-row`}
          className={styles.text}
          value={text ?? row.join(' ')}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={problem !== null}
          aria-describedby={`${id}-status`}
          onChange={(e) => {
            const value = e.target.value;
            const next = readRow(value);
            setText(value);
            setPlaying(false);
            if ('row' in next) {
              setRow(next.row);
              setForm(ownForm(next.row));
            }
          }}
        />
        <Button
          onClick={() => {
            choose(shuffle(createRng(randomSeed()), ALL));
          }}
        >
          Random row
        </Button>
        <Button
          pressed={playing}
          onClick={() => {
            restart();
            setPlaying(!playing);
          }}
        >
          Play one in
        </Button>
      </div>
      <p id={`${id}-status`} role="status" className={styles.note}>
        {playing
          ? `${played.length === 0 ? 'Play all twelve notes in any order, each once, in any octave.' : `${String(played.length)} of 12: ${played.join(', ')}.`}${repeated === null ? '' : ` ${String(repeated)} (${noteName(repeated)}) is already in the row.`}`
          : (problem ?? (read && 'note' in read ? read.note : ''))}
      </p>
      {ready && (has('forms') || has('matrix')) && (
        <FormView
          row={row}
          form={form}
          onForm={setForm}
          onPlay={(m) => audio.playSteps(m, NOTE_SECONDS)}
        />
      )}
      {ready && has('matrix') && <Matrix row={row} form={form} onForm={setForm} />}
      {ready && has('groups') && <Groups row={row} />}
    </>
  );
}

/** One form: its name, notes and sound. */
function FormView({
  row,
  form,
  onForm,
  onPlay,
}: {
  row: readonly number[];
  form: RowForm;
  onForm: (form: RowForm) => void;
  onPlay: (steps: number[][]) => void;
}) {
  const id = useId();
  const notes = rowForm(row, form);
  const pitches = rowPitches(notes);
  const steps = pitches.map((p) => [pitchToMidi(p)]);
  const name = formatForm(form);
  return (
    <section aria-label="Form">
      <div className={styles.controls} role="group" aria-label="Choose a form">
        {ROW_KINDS.map((kind) => (
          <Button
            key={kind}
            pressed={kind === form.kind}
            aria-label={ROW_KIND_NAMES[kind]}
            title={ROW_KIND_NAMES[kind]}
            onClick={() => {
              onForm({ kind, n: form.n });
            }}
          >
            {kind}
          </Button>
        ))}
        <label htmlFor={`${id}-n`}>number</label>
        <select
          id={`${id}-n`}
          value={form.n}
          onChange={(e) => {
            onForm({ kind: form.kind, n: Number(e.target.value) });
          }}
        >
          {ALL.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <Button
          onClick={() => {
            onPlay(steps);
          }}
        >
          ▶ Play
        </Button>
        <MidiExport
          title={`Row ${form.kind}${String(form.n)}`}
          notes={() => stepsToNotes(steps, NOTE_SECONDS)}
        />
      </div>
      <p role="status" data-testid="row-form">
        <strong>{name}</strong> ({ROW_KIND_NAMES[form.kind].toLowerCase()}): {notes.join(', ')}
      </p>
      <LabelledStaff
        clef="treble"
        columns={pitches.map((p) => [p])}
        under={notes.map(String)}
        label={`${name}: ${pitches.map(formatPitch).join(' ')}`}
      />
    </section>
  );
}

/** The 12 × 12 matrix. Its labels are buttons: P at the left, R at the right, I at the top, RI at the bottom. */
function Matrix({
  row,
  form,
  onForm,
}: {
  row: readonly number[];
  form: RowForm;
  onForm: (form: RowForm) => void;
}) {
  const id = useId();
  const [names, setNames] = useState(false);
  const matrix = useMemo(() => rowMatrix(row), [row]);
  const across = form.kind === 'P' || form.kind === 'R';
  const label = (f: RowForm) => (
    <button
      type="button"
      className={styles.label}
      aria-pressed={f.kind === form.kind && f.n === form.n}
      onClick={() => {
        onForm(f);
      }}
    >
      {formatForm(f)}
    </button>
  );
  const top = matrix[0] ?? [];
  const edge = (kind: 'I' | 'RI') => (
    <tr>
      <td />
      {top.map((n) => (
        <th key={n} scope="col">
          {label({ kind, n })}
        </th>
      ))}
      <td />
    </tr>
  );
  return (
    <section className={styles.part} aria-label="Matrix">
      <label htmlFor={`${id}-names`} className={styles.note}>
        <input
          id={`${id}-names`}
          type="checkbox"
          checked={names}
          onChange={(e) => {
            setNames(e.target.checked);
          }}
        />{' '}
        Note names
      </label>
      <div className={styles.wrap} tabIndex={0} role="region" aria-label="Matrix, 12 by 12">
        <table className={styles.matrix}>
          <thead>{edge('I')}</thead>
          <tbody>
            {matrix.map((line) => {
              const [n = 0] = line;
              return (
                <tr key={n}>
                  <th scope="row">{label({ kind: 'P', n })}</th>
                  {line.map((pc, i) => (
                    <td
                      key={i}
                      className={(across ? n : top[i]) === form.n ? styles.chosen : undefined}
                    >
                      {names ? noteName(pc) : pc}
                    </td>
                  ))}
                  <th scope="row">{label({ kind: 'R', n })}</th>
                </tr>
              );
            })}
          </tbody>
          <tfoot>{edge('RI')}</tfoot>
        </table>
      </div>
      <p className={styles.note}>
        P reads left to right, R right to left, I down, RI up. Choose a label to see and hear that
        form.
      </p>
    </section>
  );
}

const SIZES = [3, 4, 6] as const;

/** "I₁₀ (also RI₄)". */
const nameAll = ([first, ...others]: readonly RowForm[]) =>
  `${first ? formatForm(first) : ''}${others.length > 0 ? ` (also ${others.map(formatForm).join(', ')})` : ''}`;

/** The row cut up, each group's set class, and what's special about the row. */
function Groups({ row }: { row: readonly number[] }) {
  const [size, setSize] = useState<number>(3);
  const { alike, forms, mirror, partners } = useMemo(() => findRowProperties(row), [row]);
  const facts = [
    ...alike.map(
      (a) =>
        `Every group of ${String(a.size)} is the same set class, ${a.setClass.forte} ${formatPrime(a.setClass.prime)}${a.size === 6 ? '' : ': a derived row'}.`,
    ),
    mirror
      ? `The row is also its own ${formatForm(mirror)}, so it has only ${String(forms)} different forms.`
      : `It has ${String(forms)} different forms.`,
    partners.length > 0
      ? `The first six notes of ${partners.map(nameAll).join(', ')} are the six this row’s first half leaves out, so the two can sound together without repeating a note.`
      : 'Only its own retrograde starts with exactly the six notes its first half leaves out.',
  ];
  return (
    <section className={styles.part} aria-label="Groups">
      <div className={styles.controls} role="group" aria-label="Group size">
        {SIZES.map((s) => (
          <Button
            key={s}
            pressed={s === size}
            onClick={() => {
              setSize(s);
            }}
          >
            Groups of {s}
          </Button>
        ))}
      </div>
      <div className={setStyles.tableWrap}>
        <table className={setStyles.table}>
          <thead>
            <tr>
              <th scope="col">Notes</th>
              <th scope="col">Set class</th>
            </tr>
          </thead>
          <tbody>
            {rowSegments(row, size).map((group) => {
              const c = setClassOf(group);
              return (
                <tr key={group.join()}>
                  <td>{group.join(', ')}</td>
                  <td>{c ? `${c.forte} ${formatPrime(c.prime)}` : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className={styles.note}>
        {facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </section>
  );
}
