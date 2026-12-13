/**
 * Circle of fifths (book ch. 2.6, 3.3; PLAN §8 ch. 2 widget). Major keys around the outside, their
 * relative minors inside, each a step of a 5th from its neighbours: one more sharp going clockwise,
 * one more flat going anticlockwise. Choosing a key selects it for the whole Sandbox (keyStore) and
 * plays its tonic chord; the middle shows its key signature. "MIDI" saves the key's I–IV–V–I.
 *
 * The keys are HTML buttons placed on a circle (not SVG shapes), so Tab, Enter and screen readers work
 * without extra code. The three keys at the bottom have two names (B/C♭, F♯/G♭, C♯/D♭); one button
 * per spelling would crowd the circle, so each shows both and picks the one with fewer accidentals.
 */
import {
  formatKey,
  type KeyContext,
  keyFromSignature,
  keySignature,
  sameKey,
  signatureCount,
} from '../../../engine/key';
import { formatPitchName, pitchToMidi } from '../../../engine/pitch';
import { diatonicChord } from '../../../engine/roman';
import { voiceProgression } from '../../../engine/voicing';
import { useServices } from '../../../app/useServices';
import { keyCadence } from '../../../exercises/generators/harmony';
import { stepsToNotes } from '../../../io/midi/midiFile';
import { MidiExport } from '../MidiExport/MidiExport';
import { Staff } from '../Staff/Staff';
import type { StaffColumn } from '../Staff/types';
import styles from './CircleOfFifths.module.css';

const NO_NOTES: StaffColumn[] = [];

/** Signature counts around the circle, clockwise from C at the top. */
const STEPS = [0, 1, 2, 3, 4, 5, 6, 7, -4, -3, -2, -1];
/** Where the circle has two spellings: the other signature count for the same sound. */
const ALSO: Record<number, number> = { 5: -7, 6: -6, 7: -5 };

function preferred(count: number, mode: KeyContext['mode']): KeyContext {
  const other = ALSO[count];
  const pick = other !== undefined && Math.abs(other) < Math.abs(count) ? other : count;
  return keyFromSignature(pick, mode);
}

function names(count: number, mode: KeyContext['mode']): string {
  const spell = (c: number) => {
    const t = formatPitchName(keyFromSignature(c, mode).tonic);
    return mode === 'minor' ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  };
  const other = ALSO[count];
  return other === undefined ? spell(count) : `${spell(count)}/${spell(other)}`;
}

function signatureWords(k: KeyContext): string {
  const { count, accidentals } = keySignature(k);
  if (count === 0) return 'no sharps or flats';
  const n = Math.abs(count);
  return `${String(n)} ${count > 0 ? 'sharp' : 'flat'}${n === 1 ? '' : 's'}: ${accidentals.map(formatPitchName).join(' ')}`;
}

export function CircleOfFifths({
  value,
  onSelect,
}: {
  value: KeyContext;
  onSelect: (k: KeyContext) => void;
}) {
  const { audio } = useServices();
  const selectedCount = signatureCount(value);
  const choose = (k: KeyContext) => {
    onSelect(k);
    const tonic = voiceProgression([diatonicChord(k, 1)])[0] ?? [];
    audio.playSteps([tonic.map(pitchToMidi)], 1.4);
  };

  const ring = (mode: KeyContext['mode'], radius: number) =>
    STEPS.map((count, i) => {
      const angle = (i / STEPS.length) * 2 * Math.PI;
      const k = preferred(count, mode);
      const selected =
        value.mode === mode &&
        (sameKey(value, keyFromSignature(count, mode)) ||
          (ALSO[count] !== undefined && sameKey(value, keyFromSignature(ALSO[count], mode))));
      return (
        <button
          key={`${mode}-${String(count)}`}
          type="button"
          className={mode === 'major' ? styles.major : styles.minor}
          style={{
            left: `${String(50 + radius * Math.sin(angle))}%`,
            top: `${String(50 - radius * Math.cos(angle))}%`,
          }}
          aria-pressed={selected}
          aria-label={`${formatKey(k)}, ${signatureWords(k)}`}
          onClick={() => {
            choose(k);
          }}
        >
          {names(count, mode)}
        </button>
      );
    });

  return (
    <div className={styles.wrap}>
      <div className={styles.circle} role="group" aria-label="Circle of fifths">
        <div className={styles.ringOuter} aria-hidden="true" />
        <div className={styles.ringInner} aria-hidden="true" />
        {ring('major', 42)}
        {ring('minor', 27)}
        <div className={styles.centre}>
          <strong>{formatKey(value)}</strong>
          <span>{signatureWords(value)}</span>
          <span className={styles.hint}>
            {selectedCount === 0
              ? 'The top of the circle'
              : `${String(Math.abs(selectedCount))} step${Math.abs(selectedCount) === 1 ? '' : 's'} ${selectedCount > 0 ? 'clockwise' : 'anticlockwise'} from C`}
          </span>
        </div>
      </div>
      <div className={styles.staff}>
        <Staff
          clef="treble"
          keySignature={value}
          columns={NO_NOTES}
          width={200}
          label="Key signature"
        />
        <MidiExport
          title={`I–IV–V–I in ${formatKey(value)}`}
          label="MIDI: I–IV–V–I"
          notes={() => stepsToNotes(keyCadence(value), 1)}
        />
      </div>
    </div>
  );
}
