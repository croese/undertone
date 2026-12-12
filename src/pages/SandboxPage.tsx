/**
 * Sandbox: the Live Namer (PLAN §9 M1). Hold notes (MIDI, on-screen piano, computer keys or latch) and
 * see them on a grand staff with their name: note and scale degree, interval, or chord symbol,
 * inversion, Roman numeral and other readings. Below it, a StaffEntry to write notes and have them named.
 *
 * The key is chosen by hand or auto-detected from recent notes (KeyTracker). All naming comes from
 * `engine/namer.ts`; this page only wires input and display.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useServices } from '../app/useServices';
import { identifyChord } from '../engine/chord';
import { C_MAJOR, formatKey, type KeyContext } from '../engine/key';
import { KeyTracker } from '../engine/keyTracker';
import { nameNotes } from '../engine/namer';
import { formatPitch, type Pitch } from '../engine/pitch';
import { romanNumeral } from '../engine/roman';
import { KeySelect } from '../ui/components/KeySelect/KeySelect';
import { NamerReadout } from '../ui/components/LiveNamer/NamerReadout';
import namerStyles from '../ui/components/LiveNamer/LiveNamer.module.css';
import { RomanNumeral } from '../ui/components/RomanNumeral/RomanNumeral';
import { Staff } from '../ui/components/Staff/Staff';
import { StaffEntry } from '../ui/components/StaffEntry/StaffEntry';
import { useInputStore } from '../state/inputStore';
import styles from './Page.module.css';

/** One chord at a time: a narrow staff keeps it next to its name. */
const NAMER_STAFF_WIDTH = 340;

function useDetectedKey(): KeyContext | null {
  const { midi } = useServices();
  const tracker = useRef(new KeyTracker());
  const [detected, setDetected] = useState<KeyContext | null>(null);
  useEffect(
    () =>
      midi.subscribe((event) => {
        if (event.type !== 'noteOn') return;
        const next = tracker.current.add(event.midi, event.time);
        setDetected((prev) => (prev && next && formatKey(prev) === formatKey(next) ? prev : next));
      }),
    [midi],
  );
  return detected;
}

function WrittenName({ pitches, keyContext }: { pitches: Pitch[]; keyContext: KeyContext }) {
  if (pitches.length === 0) return <p className={styles.muted}>Write a chord to have it named.</p>;
  const [best] = identifyChord(pitches, keyContext);
  if (!best) return <p className={styles.muted}>{pitches.map(formatPitch).join(' ')}</p>;
  const roman = romanNumeral(best, keyContext);
  const respelled = best.pitches.some(
    (p, i) => formatPitch(p) !== formatPitch(pitches[i] as Pitch),
  );
  return (
    <p data-testid="written-name">
      <strong>{best.symbol}</strong>
      {roman ? (
        <>
          {' '}
          — <RomanNumeral analysis={roman} />
        </>
      ) : null}
      {respelled ? (
        <span className={styles.muted}> (as spelled, this isn't a stacked-thirds chord)</span>
      ) : null}
    </p>
  );
}

export function SandboxPage() {
  const { sounding, latched } = useInputStore(
    useShallow((s) => ({ sounding: s.sounding, latched: s.latched })),
  );
  const [chosenKey, setChosenKey] = useState<KeyContext | null>(null);
  const detected = useDetectedKey();
  const keyContext = chosenKey ?? detected ?? C_MAJOR;
  const [written, setWritten] = useState<Pitch[][]>([]);

  const notes = useMemo(
    () => [...new Set([...sounding, ...latched])].sort((a, b) => a - b),
    [sounding, latched],
  );
  const result = useMemo(() => nameNotes(notes, keyContext), [notes, keyContext]);
  const columns = useMemo(
    () => [{ notes: result.kind === 'empty' ? [] : result.pitches.map((pitch) => ({ pitch })) }],
    [result],
  );

  return (
    <>
      <h1>Sandbox: Live Namer</h1>
      <p className={styles.lead}>
        Hold notes on your keyboard, the on-screen piano or the computer keys. They appear on the
        staff, spelled for the key, with their name.
      </p>
      <div className={styles.card}>
        <KeySelect value={chosenKey} detected={detected} onChange={setChosenKey} />
      </div>
      <section className={styles.card} aria-labelledby="namer-heading">
        <h2 id="namer-heading">Now playing</h2>
        <div className={namerStyles.layout}>
          <Staff
            clef="grand"
            keySignature={keyContext}
            columns={columns}
            width={NAMER_STAFF_WIDTH}
          />
          <div aria-live="polite" data-testid="namer">
            <NamerReadout result={result} keyName={formatKey(keyContext)} />
          </div>
        </div>
      </section>
      <section className={styles.card} aria-labelledby="write-heading">
        <h2 id="write-heading">Write on the staff</h2>
        <p className={styles.muted}>
          Try the staff entry: click lines and spaces, type note names, or play while it's focused.
        </p>
        <StaffEntry
          clef="grand"
          keySignature={keyContext}
          label="Staff entry"
          onChange={setWritten}
        />
        <WrittenName pitches={written.at(-1) ?? []} keyContext={keyContext} />
      </section>
    </>
  );
}
