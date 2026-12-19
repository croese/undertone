/**
 * The set calculator (book ch. 33, M9c): choose notes on the clock or type them, and see the set's normal form, prime
 * form, interval vector and Forte number, each with its working, and what Tₙ and TₙI turn it into. Lessons `show` the
 * parts they've reached; the Sandbox shows all of them and, with `live`, takes the notes you hold.
 *
 * Held notes: the first note pressed after letting go of everything starts a new set, and each note pressed while
 * others are held joins it. So a chord can be released in any order without the set shrinking. Latched notes are in the
 * set exactly while they're switched on.
 */
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/useServices';
import { formatPitchName, pitchToMidi } from '../../../engine/pitch';
import {
  complement,
  familiarName,
  findNormalForm,
  findPrimeForm,
  formatOperation,
  formatPrime,
  formatSet,
  formatVector,
  forteOwnForm,
  intervalPairs,
  intervalVector,
  normalForm,
  operate,
  operateOnSet,
  orderings,
  parseSet,
  type ReadSet,
  readSet,
  risingPitches,
  setClassOf,
  toPcSet,
  zPartner,
} from '../../../engine/setTheory';
import { useInputStore } from '../../../state/inputStore';
import { Button } from '../Button';
import { LabelledStaff } from '../Lesson/LabelledStaff';
import { PitchClassClock } from './PitchClassClock';
import { SET_PARTS, type SetPart } from './setParts';
import styles from './SetTheory.module.css';

/**
 * Calls `onChange` with the set being played. Latched notes count exactly while they're latched. Held notes add up until
 * all of them are let go, and letting go doesn't take them out.
 */
function useHeldSet(live: boolean, onChange: (pcs: number[]) => void) {
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    if (!live) return;
    let latched = new Set<number>();
    let building = new Set<number>();
    /** Switched off in the latch but still ringing on the pedal: no longer in the set. */
    let ringing = new Set<number>();
    let last = '';
    const follow = ({ sounding, latched: on }: { sounding: number[]; latched: number[] }) => {
      const off = [...latched].filter((m) => !on.includes(m));
      const latchChanged = off.length > 0 || on.some((m) => !latched.has(m));
      latched = new Set(on);
      ringing = new Set(
        [...ringing, ...off].filter((m) => sounding.includes(m) && !latched.has(m)),
      );
      const held = sounding.filter((m) => !latched.has(m) && !ringing.has(m));
      building = new Set(
        held.length > 0 ? [...building, ...held].filter((m) => !latched.has(m)) : [],
      );
      const next = toPcSet([...latched, ...building]);
      if (next.length === 0) last = '';
      // Letting go of held notes leaves the set as it was.
      if ((held.length === 0 && !latchChanged) || (next.length > 0 && next.join() === last)) return;
      last = next.join();
      onChangeRef.current(next);
    };
    const { sounding, latched: on } = useInputStore.getState();
    if (sounding.length > 0) follow({ sounding, latched: on });
    return useInputStore.subscribe((now, before) => {
      if (now.sounding !== before.sounding || now.latched !== before.latched) follow(now);
    });
  }, [live]);
}

const NOTHING_TYPED: ReadSet = { pcs: [] };

export function SetCalculator({
  start = [],
  show = SET_PARTS,
  live = false,
  invert: startInvert = false,
  n: startN = 0,
}: {
  start?: readonly number[];
  show?: readonly SetPart[];
  live?: boolean;
  invert?: boolean;
  n?: number;
}) {
  const { audio } = useServices();
  const id = useId();
  const [pcs, setPcs] = useState<number[]>(() => toPcSet(start));
  const [text, setText] = useState<string | null>(null);
  const [invert, setInvert] = useState(startInvert);
  const [n, setN] = useState(startN);
  useHeldSet(live, (held) => {
    setPcs(held);
    setText(null);
  });

  const typed = text === null ? NOTHING_TYPED : readSet(text);
  const set = normalForm(pcs);
  const has = (part: SetPart) => show.includes(part);
  const op = { invert, n };
  const moved = operateOnSet(set, op);
  const changes = has('operation') && moved.join() !== set.join();
  const play = (...sets: (readonly number[])[]) => {
    const chords = sets.map((s) => risingPitches(s).map(pitchToMidi));
    const steps = chords.flatMap((c) => [...c.map((m) => [m]), c]);
    audio.playSteps(
      steps,
      steps.map((s) => (s.length > 1 ? 1.2 : 0.35)),
    );
  };
  const choose = (next: number[]) => {
    setPcs(next);
    setText(null);
  };

  return (
    <>
      <div className={styles.controls}>
        <label htmlFor={`${id}-text`}>Numbers or notes</label>
        <input
          id={`${id}-text`}
          value={text ?? pcs.join(' ')}
          placeholder="11 2 3, B D E♭ or 014"
          autoComplete="off"
          aria-invalid={typed === null}
          aria-describedby={`${id}-error`}
          onChange={(e) => {
            setText(e.target.value);
            // Nothing is worked out from a text that can't be read.
            setPcs(parseSet(e.target.value) ?? []);
          }}
        />
        <Button
          disabled={pcs.length === 0 && !text}
          onClick={() => {
            choose([]);
          }}
        >
          Clear
        </Button>
        <Button
          disabled={pcs.length === 0}
          onClick={() => {
            play(set);
          }}
        >
          ▶ Play
        </Button>
        <span id={`${id}-error`} role="status">
          {typed === null
            ? 'Type numbers from 0 to 11, note names, or a prime form such as 0148.'
            : typed.note}
        </span>
      </div>
      <div className={styles.layout}>
        <PitchClassClock
          pcs={pcs}
          second={changes ? moved : []}
          onToggle={(pc) => {
            choose(toPcSet(pcs.includes(pc) ? pcs.filter((p) => p !== pc) : [...pcs, pc]));
          }}
        />
        <div className={styles.results}>
          {typed === null ? null : pcs.length === 0 ? (
            <p className={styles.note}>
              Choose some notes{live ? ', or hold them on your keyboard or the piano below' : ''}.
            </p>
          ) : (
            <>
              <Facts set={set} show={show} />
              {set.length <= 8 && (
                <LabelledStaff
                  clef="treble"
                  columns={risingPitches(set).map((p) => [p])}
                  under={set.map(String)}
                  width={Math.max(220, 70 + 34 * set.length)}
                  label={`The set rising: ${risingPitches(set).map(formatPitchName).join(' ')}`}
                />
              )}
            </>
          )}
        </div>
      </div>
      {has('operation') && pcs.length > 0 && (
        <section className={styles.working} aria-label="Transpose or invert">
          <div className={styles.controls}>
            <Button
              pressed={!invert}
              onClick={() => {
                setInvert(false);
              }}
            >
              Transpose
            </Button>
            <Button
              pressed={invert}
              onClick={() => {
                setInvert(true);
              }}
            >
              Invert, then transpose
            </Button>
            <label htmlFor={`${id}-n`}>n</label>
            <select
              id={`${id}-n`}
              value={n}
              onChange={(e) => {
                setN(Number(e.target.value));
              }}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
            <Button
              onClick={() => {
                play(set, moved);
              }}
            >
              ▶ Both sets
            </Button>
          </div>
          <p role="status">
            <strong>
              {formatOperation(op)} of {formatSet(set)} = {formatSet(moved)}
            </strong>{' '}
            <span className={styles.note}>
              (
              {set
                .map((p) =>
                  invert
                    ? `${String(n)} − ${String(p)} = ${String(operate(p, op))}`
                    : `${String(p)} + ${String(n)} = ${String(operate(p, op))}`,
                )
                .join(', ')}
              {', mod 12'})
            </span>
          </p>
          <p className={styles.note}>
            {changes ? 'The dashed shape on the clock is the new set.' : 'The set stays as it is.'}
          </p>
        </section>
      )}
      {pcs.length > 1 && has('normal') && <Orderings set={set} />}
      {pcs.length > 1 && has('prime') && <PrimeSteps set={set} />}
      {pcs.length > 1 && has('vector') && <Pairs set={set} />}
    </>
  );
}

/** The set's names, as far as `show` goes. */
function Facts({ set, show }: { set: readonly number[]; show: readonly SetPart[] }) {
  const has = (part: SetPart) => show.includes(part);
  const found = setClassOf(set);
  const partner = found && zPartner(found);
  const own = found && forteOwnForm(found);
  const familiar = found && familiarName(found);
  const rest = complement(set);
  const other = setClassOf(rest);
  const rows: [string, ReactNode][] = [];
  if (has('normal')) rows.push(['Normal form', formatSet(set)]);
  else rows.push(['Numbers', toPcSet(set).join(', ')]);
  if (has('prime'))
    rows.push([
      'Prime form',
      `${formatPrime(findPrimeForm(set).prime)}${own ? ` (Forte’s own method gives ${formatPrime(own)})` : ''}`,
    ]);
  if (has('vector')) rows.push(['Interval vector', formatVector(intervalVector(set))]);
  if (has('class')) {
    rows.push(['Forte number', found?.forte ?? 'For sets of 3 to 9 notes only']);
    if (familiar) rows.push(['Also known as', familiar]);
    if (partner)
      rows.push([
        'Z-related to',
        `${partner.forte} ${formatPrime(partner.prime)}, with the same interval vector`,
      ]);
    if (rest.length > 0)
      rows.push(['Complement', `${formatSet(rest)}${other ? `, ${other.forte}` : ''}`]);
  }
  return (
    <dl className={styles.facts} aria-live="polite" data-testid="set-facts">
      {rows.map(([name, value]) => (
        <div key={name} style={{ display: 'contents' }}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const SETTLED = {
  span: 'It has the smallest span.',
  inside:
    'The spans tie, so look at the note before the last, then the one before that: the smaller, the better.',
  lowest: 'They tie all the way through, so the one with the lowest first number wins.',
};

function Orderings({ set }: { set: readonly number[] }) {
  const n = findNormalForm(set);
  return (
    <details className={styles.working} open={set.length < 6}>
      <summary>How the normal form is found</summary>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Half steps above the first</th>
              <th scope="col">Span</th>
            </tr>
          </thead>
          <tbody>
            {orderings(set).map((o) => (
              <tr key={o.pcs.join()} className={o.pcs[0] === n.pcs[0] ? styles.chosen : undefined}>
                <td>
                  {formatSet(o.pcs)}
                  {o.pcs[0] === n.pcs[0] && ' ✓'}
                </td>
                <td>{o.sizes.join(', ')}</td>
                <td>{o.sizes.at(-1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>{SETTLED[n.settledBy]}</p>
    </details>
  );
}

function PrimeSteps({ set }: { set: readonly number[] }) {
  const p = findPrimeForm(set);
  const rows = [
    { name: 'The set', normal: p.normal, zeroed: p.zeroed, chosen: p.from !== 'inversion' },
    {
      name: 'Its inversion',
      normal: p.inverted,
      zeroed: p.invertedZeroed,
      chosen: p.from === 'inversion',
    },
  ];
  return (
    <details className={styles.working} open={set.length < 6}>
      <summary>How the prime form is found</summary>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <td />
              <th scope="col">Normal form</th>
              <th scope="col">From 0</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={r.chosen ? styles.chosen : undefined}>
                <th scope="row">{r.name}</th>
                <td>{formatSet(r.normal)}</td>
                <td>
                  {r.zeroed.join(', ')}
                  {r.chosen && ' ✓'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>
        {p.from === 'both'
          ? 'Both are the same: the set is its own mirror image.'
          : 'The one packed more to the left is the prime form.'}
      </p>
    </details>
  );
}

function Pairs({ set }: { set: readonly number[] }) {
  const count = (set.length * (set.length - 1)) / 2;
  return (
    <details className={styles.working} open={set.length < 6}>
      <summary>The pairs behind the interval vector</summary>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Interval class</th>
              <th scope="col">Pairs</th>
              <th scope="col">How many</th>
            </tr>
          </thead>
          <tbody>
            {intervalPairs(set).map((pairs, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                <td>{pairs.map(([a, b]) => `${String(a)}–${String(b)}`).join(', ') || '–'}</td>
                <td>{pairs.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>
        {set.length} notes make {count} {count === 1 ? 'pair' : 'pairs'}, so the digits add up to{' '}
        {count}.
      </p>
    </details>
  );
}
