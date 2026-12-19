/**
 * Lesson widgets, ch. 33 (M9c): the set calculator showing the parts a lesson has reached
 * (`<PitchClassSets set="11 2 3 7" show="normal|prime" />`), and a table of every set class.
 */
import { useId, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { pitchToMidi } from '../../../engine/pitch';
import {
  complement,
  formatPrime,
  formatVector,
  forteOwnForm,
  parseSet,
  risingPitches,
  SET_CLASSES,
  setClassOf,
} from '../../../engine/setTheory';
import { Button } from '../Button';
import { SetCalculator } from '../SetTheory/SetCalculator';
import { SET_PARTS, type SetPart } from '../SetTheory/setParts';
import setStyles from '../SetTheory/SetTheory.module.css';
import styles from './Lesson.module.css';

export function PitchClassSets({
  set,
  show = '',
  title = 'Try it: pitch-class sets',
  op,
}: {
  /** Numbers or note names. */
  set: string;
  /** The parts to show, "|"-separated; none shows the clock and the numbers. */
  show?: string;
  title?: string;
  /** The operation to start with: "T4" or "T7I". */
  op?: string;
}) {
  const start = parseSet(set);
  const parts = show.split('|').filter(Boolean);
  const unknown = parts.find((p) => !SET_PARTS.includes(p as SetPart));
  const operation = /^T(\d+)(I?)$/.exec(op ?? 'T0');
  if (!start || unknown || !operation)
    throw new Error(`PitchClassSets: ${set} ${show} ${op ?? ''}`);
  return (
    <section className={styles.widget} aria-label="Pitch-class sets">
      <h3>{title}</h3>
      <SetCalculator
        start={start}
        show={parts as SetPart[]}
        n={Number(operation[1])}
        invert={operation[2] === 'I'}
      />
    </section>
  );
}

const SIZES = [3, 4, 5, 6] as const;

export function SetClassTable() {
  const { audio } = useServices();
  const id = useId();
  const [size, setSize] = useState(3);
  const [zOnly, setZOnly] = useState(false);
  const rows = SET_CLASSES.filter((c) => c.prime.length === size && (!zOnly || c.z));
  const form = (c: (typeof SET_CLASSES)[number]) =>
    `${c.forte} ${formatPrime(c.prime)}${forteOwnForm(c) ? '*' : ''}`;
  return (
    <section className={styles.widget} aria-label="Set classes">
      <h3>Every set class</h3>
      <div className={styles.controls} role="group" aria-label="Number of notes">
        {SIZES.map((s) => (
          <Button
            key={s}
            pressed={s === size}
            onClick={() => {
              setSize(s);
            }}
          >
            {s === 6 ? '6 notes' : `${String(s)} and ${String(12 - s)} notes`}
          </Button>
        ))}
        <label htmlFor={`${id}-z`}>
          <input
            id={`${id}-z`}
            type="checkbox"
            checked={zOnly}
            onChange={(e) => {
              setZOnly(e.target.checked);
            }}
          />{' '}
          Z-related only
        </label>
      </div>
      <div
        className={setStyles.longTable}
        tabIndex={0}
        role="region"
        aria-label="Table of set classes"
      >
        <table className={setStyles.table}>
          <thead>
            <tr>
              <td />
              <th scope="col">Set class</th>
              <th scope="col">Vector</th>
              <th scope="col">Complement</th>
              <th scope="col">Its vector</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const other = setClassOf(complement(c.prime));
              return (
                <tr key={c.forte}>
                  <td>
                    <Button
                      aria-label={`Play ${c.forte}`}
                      onClick={() => {
                        const chord = risingPitches(c.prime).map(pitchToMidi);
                        audio.playSteps([...chord.map((m) => [m]), chord], 0.4);
                      }}
                    >
                      ▶
                    </Button>
                  </td>
                  <th scope="row">{form(c)}</th>
                  <td>{formatVector(c.vector)}</td>
                  <td>{other === c ? 'itself' : other ? form(other) : ''}</td>
                  <td>{other ? formatVector(other.vector) : ''}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5}>No set class of this size is Z-related.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className={styles.caption}>
        Prime forms follow Rahn. Forte’s own differ for the six marked *.
      </p>
    </section>
  );
}
