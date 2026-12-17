/**
 * The species counterpoint checker (M7c): pick a cantus firmus, a species and a side, write a counterpoint,
 * and see every broken rule of book ch. 30 at once, marked on the staff and explained in a list (errors and
 * warnings told apart in words). "Show a solution" writes one that breaks none; Play sounds both parts. Used
 * in the Sandbox and, with a fixed exercise, in the chapter 30 lessons.
 */
import { useMemo, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { CANTUS_FIRMI, cantusFirmus } from '../../../exercises/cantusFirmi';
import {
  checkCounterpoint,
  type CpExercise,
  type CpLine,
  type CpMark,
  counterpointSound,
  modeLabel,
  slotCount,
  solveCounterpoint,
  type Species,
} from '../../../engine/counterpoint';
import { Button } from '../Button';
import styles from '../VoiceLeadingChecker/VoiceLeadingChecker.module.css';
import { CounterpointEntry } from './CounterpointEntry';

export interface CounterpointCheckerProps {
  /** A c.f. id from `content/cantusFirmi.ts`. */
  cantusFirmus?: string;
  species?: Species;
  /** The c.f. is the upper part (the counterpoint below it). */
  cfAbove?: boolean;
  /** A counterpoint to start with (to check or to fix). */
  initial?: CpLine;
  /** Offer pickers for the c.f., species and side (the Sandbox); a lesson's exercise stays as given. */
  choose?: boolean;
  label?: string;
}

const SPECIES_NAMES: Record<Species, string> = {
  1: 'First species (note against note)',
  2: 'Second species (two against one)',
  3: 'Third species (four against one)',
  4: 'Fourth species (suspensions)',
};

const plural = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

export function CounterpointChecker({
  cantusFirmus: cfId = 'fux-d',
  species: species0 = 1,
  cfAbove: cfAbove0 = false,
  initial,
  choose = false,
  label = 'Counterpoint',
}: CounterpointCheckerProps) {
  const { audio } = useServices();
  const [id, setId] = useState(cfId);
  const [species, setSpecies] = useState<Species>(species0);
  const [above, setAbove] = useState(cfAbove0);
  const cf = cantusFirmus(id) ?? CANTUS_FIRMI[0];
  // Fourth species is written above the c.f. (book §30.5).
  const cfAbove = species === 4 ? false : above;
  const exercise: CpExercise | null = useMemo(
    () => (cf ? { cf: cf.notes, mode: cf.mode, species, cfAbove } : null),
    [cf, species, cfAbove],
  );
  const [line, setLine] = useState<CpLine>(initial ?? []);
  // A new exercise or a solution starts the entry over.
  const [version, setVersion] = useState(0);
  const [start, setStart] = useState<CpLine | undefined>(initial);
  const stopRef = useRef<(() => void) | null>(null);

  const found = useMemo(
    () => (exercise ? checkCounterpoint(exercise, line) : []),
    [exercise, line],
  );
  const marks = useMemo(() => {
    const out: (CpMark | undefined)[] = [];
    for (const v of found)
      for (const s of v.slots)
        if (out[s] !== 'wrong') out[s] = v.severity === 'error' ? 'wrong' : 'warning';
    return out;
  }, [found]);
  if (!cf || !exercise) return null;

  const restart = (next: CpLine | undefined) => {
    setStart(next);
    setLine(next ?? []);
    setVersion((v) => v + 1);
  };
  const solve = () => {
    restart(solveCounterpoint(exercise, Math.random) ?? undefined);
  };
  const play = () => {
    stopRef.current?.();
    stopRef.current = audio.playTimed(counterpointSound(exercise, line).notes);
  };

  const errors = found.filter((v) => v.severity === 'error').length;
  const warnings = found.length - errors;
  const count = slotCount(species, cf.notes.length);
  const written = line.filter(Boolean).length;
  const summary =
    written === 0
      ? 'Write a counterpoint to check it.'
      : found.length === 0
        ? written === count
          ? 'No errors or warnings: a correct counterpoint.'
          : `No errors or warnings so far (${String(written)} of ${String(count)} notes).`
        : `${plural(errors, 'error')}, ${plural(warnings, 'warning')}.`;

  return (
    <section className={styles.checker} aria-label={label}>
      {choose && (
        <div className={styles.row}>
          <label>
            Cantus firmus{' '}
            <select
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                restart(undefined);
              }}
            >
              {CANTUS_FIRMI.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Species{' '}
            <select
              value={species}
              onChange={(e) => {
                setSpecies(Number(e.target.value) as Species);
                restart(undefined);
              }}
            >
              {([1, 2, 3, 4] as const).map((s) => (
                <option key={s} value={s}>
                  {SPECIES_NAMES[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Write it{' '}
            <select
              value={cfAbove ? 'below' : 'above'}
              disabled={species === 4}
              onChange={(e) => {
                setAbove(e.target.value === 'below');
                restart(undefined);
              }}
            >
              <option value="above">above the c.f.</option>
              <option value="below">below the c.f.</option>
            </select>
          </label>
        </div>
      )}
      <p className={styles.controls}>
        {modeLabel(cf.mode)}. {SPECIES_NAMES[species]}, the counterpoint{' '}
        {cfAbove ? 'below' : 'above'} the cantus firmus.
      </p>
      <CounterpointEntry
        key={`${id}-${String(species)}-${String(cfAbove)}-${String(version)}`}
        exercise={exercise}
        label={label}
        initial={start}
        onChange={setLine}
        marks={marks}
      />
      <div className={styles.row}>
        <Button onClick={play}>Play</Button>
        <Button onClick={solve}>Show a solution</Button>
        <p className={styles.summary} aria-live="polite">
          {summary}
        </p>
      </div>
      {found.length > 0 && (
        <ul className={styles.findings}>
          {found.map((v, i) => (
            <li key={i} data-severity={v.severity}>
              <strong>{v.severity === 'error' ? 'Error' : 'Warning'}:</strong> {v.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
