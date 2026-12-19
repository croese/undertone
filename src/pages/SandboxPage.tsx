/**
 * Sandbox, in tabs (`?tab=`): the Live Namer (PLAN §9 M1), the circle of fifths and the diatonic chord
 * ladder (M3; they move into lessons in M4), and the progression builder (M6a; `&text=` starts it with a
 * progression, as the pivot-chord finder sends one, M6c), the voice-leading checker (M7: four parts
 * on a grand staff, checked as you write), the counterpoint checker (M7c), the pitch-class set calculator (M9c)
 * and the tone-row tool (M9d). All but the last two share the key (keyStore).
 *
 * Live Namer: hold notes (MIDI, on-screen piano, computer keys or latch) and
 * see them on a grand staff with their name: note and scale degree, interval, or chord symbol,
 * inversion, Roman numeral and other readings. The last chord held can be saved as MIDI, and a recorder
 * saves what you play as a .mid take (M3). Below, a StaffEntry to write notes and have them named.
 *
 * The key is chosen by hand or auto-detected from recent notes (keyStore; detection runs in
 * app/wiring.ts, so the dock spells with the same key). All naming comes from `engine/namer.ts`; this
 * page only wires input and display.
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { identifyChord } from '../engine/chord';
import { formatKey, type KeyContext } from '../engine/key';
import { nameNotes, type NamerResult } from '../engine/namer';
import { formatPitch, type Pitch } from '../engine/pitch';
import { stepsToNotes } from '../io/midi/midiFile';
import { romanNumeral } from '../engine/roman';
import { ChordLadder } from '../ui/components/ChordLadder/ChordLadder';
import { CircleOfFifths } from '../ui/components/CircleOfFifths/CircleOfFifths';
import { KeySelect } from '../ui/components/KeySelect/KeySelect';
import { NamerReadout } from '../ui/components/LiveNamer/NamerReadout';
import { MidiExport } from '../ui/components/MidiExport/MidiExport';
import { ProgressionBuilder } from '../ui/components/ProgressionBuilder/ProgressionBuilder';
import { Recorder } from '../ui/components/Recorder/Recorder';
import namerStyles from '../ui/components/LiveNamer/LiveNamer.module.css';
import { RomanNumeral } from '../ui/components/RomanNumeral/RomanNumeral';
import { SetCalculator } from '../ui/components/SetTheory/SetCalculator';
import { Staff } from '../ui/components/Staff/Staff';
import { StaffEntry } from '../ui/components/StaffEntry/StaffEntry';
import { ToneRowTool } from '../ui/components/ToneRow/ToneRowTool';
import { VoiceLeadingChecker } from '../ui/components/VoiceLeadingChecker/VoiceLeadingChecker';
import { CounterpointChecker } from '../ui/components/Counterpoint/CounterpointChecker';
import { useInputStore } from '../state/inputStore';
import { selectCurrentKey, useKeyStore } from '../state/keyStore';
import { useSettingsStore } from '../state/settingsStore';
import styles from './Page.module.css';

/** One chord at a time: a narrow staff keeps it next to its name. */
const NAMER_STAFF_WIDTH = 340;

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

/** A short name for a held note set, for its MIDI file: "Cmaj7", "M3", "E♭4". */
function exportTitle(result: NamerResult): string {
  switch (result.kind) {
    case 'chord':
    case 'jazz':
      return result.best.chord.symbol;
    case 'interval':
      return `${result.pitches.map(formatPitch).join('–')} (${result.name})`;
    case 'note':
    case 'notes':
      return result.pitches.map(formatPitch).join(' ');
    case 'empty':
      return 'Chord';
  }
}

/** E F G D♭ G♭ E♭ A♭ D B C A B♭. */
const SUITE_OP_25 = [4, 5, 7, 1, 6, 3, 8, 2, 11, 0, 9, 10];

const TABS = [
  { id: 'namer', label: 'Live Namer' },
  { id: 'circle', label: 'Circle of fifths' },
  { id: 'ladder', label: 'Chord ladder' },
  { id: 'progression', label: 'Progressions' },
  { id: 'voices', label: 'Four parts' },
  { id: 'counterpoint', label: 'Counterpoint' },
  { id: 'sets', label: 'Pitch-class sets' },
  { id: 'rows', label: 'Tone rows' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function SandboxPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabId = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'namer';
  const { chosenKey, detected, setChosenKey } = useKeyStore(
    useShallow((s) => ({ chosenKey: s.chosen, detected: s.detected, setChosenKey: s.setChosen })),
  );
  const keyContext = useKeyStore(selectCurrentKey);

  return (
    <>
      <h1>Sandbox</h1>
      <div className={styles.tabs} role="tablist" aria-label="Sandbox tools">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={styles.tab}
            onClick={() => {
              setParams(t.id === 'namer' ? {} : { tab: t.id }, { replace: true });
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* Sets and rows have no key. */}
      {tab !== 'sets' && tab !== 'rows' && (
        <div className={styles.card}>
          <KeySelect value={chosenKey} detected={detected} onChange={setChosenKey} />
        </div>
      )}
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'namer' && <LiveNamer keyContext={keyContext} />}
        {tab === 'circle' && (
          <section className={styles.card} aria-label="Circle of fifths">
            <p className={styles.muted}>
              Each step clockwise adds a sharp (or takes away a flat): the next key is a 5th up.
              Inside are the relative minors, with the same key signatures. Choose a key to hear its
              tonic chord; it becomes the Sandbox key.
            </p>
            <CircleOfFifths value={keyContext} onSelect={setChosenKey} />
          </section>
        )}
        {tab === 'ladder' && (
          <section className={styles.card} aria-label="Chord ladder">
            <p className={styles.muted}>
              The chords built on each note of the scale. Choose a rung to hear it.
            </p>
            <ChordLadder keyContext={keyContext} />
          </section>
        )}
        {tab === 'progression' && (
          <section className={styles.card} aria-label="Progression builder">
            <p className={styles.muted}>
              Build a progression from Roman numerals: type them, choose them below, or play them
              in. It's voiced in four parts, follows the Sandbox key, and saves as MIDI for your
              DAW.
            </p>
            <ProgressionBuilder
              // A new ?text= (sent from the pivot-chord finder) starts the builder over with it.
              key={params.get('text') ?? ''}
              keyContext={keyContext}
              {...(params.get('text') ? { initial: params.get('text') ?? '' } : {})}
            />
          </section>
        )}
        {tab === 'voices' && (
          <section className={styles.card} aria-label="Voice-leading checker">
            <p className={styles.muted}>
              Write a progression in four parts: click the staff, type note names, or play each
              chord (four keys together) or one note at a time. Every broken part-writing rule is
              marked on the staff and explained below; errors break a rule, warnings are advice on
              style.
            </p>
            <VoiceLeadingChecker keyContext={keyContext} offerNcts />
          </section>
        )}
        {tab === 'counterpoint' && (
          <section className={styles.card} aria-label="Counterpoint checker">
            <p className={styles.muted}>
              Choose a cantus firmus and a species, then write a counterpoint against it: click the
              staff, type note names, or play it one note at a time. Every broken rule of species
              counterpoint is marked and explained below. “Show a solution” writes one that breaks
              none.
            </p>
            <CounterpointChecker choose />
          </section>
        )}
        {tab === 'sets' && (
          <section className={styles.card} aria-label="Set calculator">
            <p className={styles.muted}>
              Hold some notes, choose them on the clock, or type them. You get the set’s normal
              form, prime form, interval vector and Forte number, and what transposing or inverting
              it gives.
            </p>
            <SetCalculator live />
          </section>
        )}
        {tab === 'rows' && (
          <section className={styles.card} aria-label="Tone rows">
            <p className={styles.muted}>
              Type a twelve-tone row, play one in or draw one at random. Then see, hear and save any
              of its 48 forms, or choose them from the matrix. It starts with the row of
              Schoenberg’s Suite for Piano, op. 25.
            </p>
            <ToneRowTool start={SUITE_OP_25} />
          </section>
        )}
      </div>
    </>
  );
}

function LiveNamer({ keyContext }: { keyContext: KeyContext }) {
  const { sounding, latched } = useInputStore(
    useShallow((s) => ({ sounding: s.sounding, latched: s.latched })),
  );
  const [written, setWritten] = useState<Pitch[][]>([]);

  const notes = useMemo(
    () => [...new Set([...sounding, ...latched])].sort((a, b) => a - b),
    [sounding, latched],
  );
  const { jazz, setSettings } = useSettingsStore(
    useShallow((s) => ({ jazz: s.jazzNamer, setSettings: s.set })),
  );
  const result = useMemo(() => nameNotes(notes, keyContext, { jazz }), [notes, keyContext, jazz]);
  // The last notes held stay exportable after you let go (you need a hand free to click).
  const [lastHeld, setLastHeld] = useState<number[]>([]);
  if (notes.length > 0 && notes !== lastHeld) setLastHeld(notes);
  const lastResult = useMemo(
    () => nameNotes(lastHeld, keyContext, { jazz }),
    [lastHeld, keyContext, jazz],
  );
  const columns = useMemo(
    () => [{ notes: result.kind === 'empty' ? [] : result.pitches.map((pitch) => ({ pitch })) }],
    [result],
  );

  return (
    <>
      <p className={styles.lead}>
        Hold notes on your keyboard, the on-screen piano or the computer keys. They appear on the
        staff, spelled for the key, with their name.
      </p>
      <section className={styles.card} aria-labelledby="namer-heading">
        <h2 id="namer-heading">Now playing</h2>
        <label>
          <input
            type="checkbox"
            checked={jazz}
            onChange={(e) => {
              setSettings({ jazzNamer: e.target.checked });
            }}
          />{' '}
          Jazz chords: 9ths, 11ths, 13ths, altered dominants and voicings without a root
        </label>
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
        <div className={styles.row}>
          <MidiExport
            title={exportTitle(lastResult)}
            label={lastHeld.length > 0 ? `MIDI: ${exportTitle(lastResult)}` : 'MIDI'}
            notes={() => stepsToNotes([lastHeld], 2)}
            disabled={lastHeld.length === 0}
          />
          <span className={styles.muted}>Saves the last notes you held as one chord.</span>
        </div>
      </section>
      <section className={styles.card} aria-labelledby="record-heading">
        <h2 id="record-heading">Record</h2>
        <p className={styles.muted}>
          Record what you play, then save it as a MIDI file or drag it into your DAW. Timing is kept
          as played.
        </p>
        <Recorder />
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
