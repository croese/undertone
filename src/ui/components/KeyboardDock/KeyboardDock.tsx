/**
 * The always-visible piano dock at the bottom of every page: the on-screen keyboard connected to
 * MidiService, plus latch mode (Submit/Clear) and the computer-keyboard octave.
 */
import { useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useServices } from '../../../app/useServices';
import { midiToSharpName, PIANO_HIGHEST, PIANO_LOWEST } from '../../../engine/midi';
import { formatPitch } from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';
import { qwertyLabelFor, QWERTY_NOTE_OFFSETS } from '../../../io/midi/qwerty';
import { useInputStore } from '../../../state/inputStore';
import { selectCurrentKey, useKeyStore } from '../../../state/keyStore';
import { useSettingsStore } from '../../../state/settingsStore';
import { Button } from '../Button';
import { PianoKeyboard } from '../PianoKeyboard/PianoKeyboard';
import { SoundPrompt } from '../SoundPrompt/SoundPrompt';
import { useFocusWithin } from '../../useFocusWithin';
import styles from './KeyboardDock.module.css';

/** The KeyStep 37's default range, C3–C6. */
const INITIAL_LEFT = 48;
const QWERTY_SPAN = Math.max(...Object.values(QWERTY_NOTE_OFFSETS));

export function KeyboardDock() {
  const { midi } = useServices();
  const { held, sounding, latched, latch, qwertyBase, sustain, pianoFocus } = useInputStore(
    useShallow((s) => ({
      held: s.held,
      sounding: s.sounding,
      latched: s.latched,
      latch: s.latch,
      qwertyBase: s.qwertyBase,
      sustain: s.sustain,
      pianoFocus: s.pianoFocus,
    })),
  );
  const qwertyEnabled = useSettingsStore((s) => s.qwertyEnabled);
  const writingOnStaff = useFocusWithin('[data-note-entry]');
  // Spell with the same key as the Live Namer, so both show the same note names.
  const currentKey = useKeyStore(selectCurrentKey);
  const showLabels = useSettingsStore((s) => s.showQwertyLabels);

  const keyLabel = useCallback(
    (m: number) => (qwertyEnabled && showLabels ? qwertyLabelFor(m, qwertyBase) : null),
    [qwertyEnabled, showLabels, qwertyBase],
  );

  const keepInView = qwertyEnabled ? [qwertyBase, qwertyBase + QWERTY_SPAN] : [];

  return (
    <section className={styles.dock} aria-label="Piano" data-keyboard-dock="">
      <div className={styles.toolbar}>
        <Button
          pressed={latch}
          onClick={() => {
            midi.setLatch(!latch);
          }}
          title="Latch mode, for the on-screen piano and computer keys: click or type keys to toggle them on, then Submit (Enter). A MIDI keyboard plays normally; just hold the chord."
        >
          Latch {latch ? 'on' : 'off'}
        </Button>
        {latch ? (
          <>
            <Button
              variant="primary"
              disabled={latched.length === 0}
              onClick={() => {
                midi.submitLatch();
              }}
            >
              Submit <kbd>Enter</kbd>
            </Button>
            <Button
              disabled={latched.length === 0}
              onClick={() => {
                midi.clearLatch();
              }}
            >
              Clear <kbd>Esc</kbd>
            </Button>
            <span className={styles.hint}>
              Latch works with the on-screen and computer keys. A MIDI keyboard plays normally.
            </span>
          </>
        ) : null}
        <SoundPrompt />
        <span className={styles.status} aria-live="polite">
          {sounding.length > 0
            ? `Playing: ${spellNotes(sounding, currentKey).map(formatPitch).join(' ')}`
            : ' '}
          {sustain ? ' · Pedal down' : ''}
        </span>
        {qwertyEnabled && (
          // Both hints in one place, the other unseen, so that the dock keeps its height when a staff gets or loses the
          // focus. At the end of a page a shorter dock moves what's above it, and a click on Check missed (PR 28 review).
          <span className={styles.hints}>
            <span
              className={styles.hint}
              aria-hidden={!writingOnStaff}
              {...(writingOnStaff ? { 'data-testid': 'qwerty-paused' } : {})}
            >
              Computer keys paused while you write on the staff (letters type note names).
            </span>
            <span className={styles.hint} aria-hidden={writingOnStaff}>
              Computer keys: <kbd>A</kbd>–<kbd>;</kbd> play from {midiToSharpName(qwertyBase)} ·{' '}
              <kbd>Z</kbd>/<kbd>X</kbd> octave
            </span>
          </span>
        )}
      </div>
      <PianoKeyboard
        low={PIANO_LOWEST}
        high={PIANO_HIGHEST}
        held={held}
        sounding={sounding}
        latched={latched}
        latch={latch}
        keyLabel={keyLabel}
        initialScrollTo={INITIAL_LEFT}
        keepInView={keepInView}
        showRange={pianoFocus}
        onPress={(m) => {
          midi.press(m, 'onscreen');
        }}
        onRelease={(m) => {
          midi.release(m, 'onscreen');
        }}
        onToggle={(m) => {
          midi.toggleLatched(m, 'onscreen');
        }}
      />
    </section>
  );
}
