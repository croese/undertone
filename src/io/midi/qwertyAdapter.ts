/**
 * Connects window keyboard events to MidiService using the mapping in `qwerty.ts`.
 *
 * - Hold keys to play (several at once for chords), or in latch mode each press toggles a key.
 * - Z / X shift the octave. A key held across a shift still releases the note it started.
 * - Enter submits latched notes; Escape clears them.
 * - Ignores typing in form fields, shortcuts (Cmd/Ctrl/Alt) and key repeat.
 */
import type { MidiService } from './MidiService';
import { qwertyCodeToMidi, qwertyOctaveShift, shouldIgnoreKeyEvent } from './qwerty';
import { PIANO_HIGHEST, PIANO_LOWEST } from '../../engine/midi';

export interface QwertyAdapterOptions {
  isEnabled: () => boolean;
  getBase: () => number;
  setBase: (base: number) => void;
}

export function attachQwertyPiano(
  target: Window,
  service: MidiService,
  options: QwertyAdapterOptions,
): () => void {
  /** Physical key → the note it started, so releases match presses across octave shifts. */
  const down = new Map<string, number>();

  const onKeyDown = (e: KeyboardEvent) => {
    if (!options.isEnabled() || shouldIgnoreKeyEvent(e)) return;

    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && service.isLatched) {
      if (isButtonLike(e.target)) return; // let Enter activate the focused button
      e.preventDefault();
      service.submitLatch();
      return;
    }
    if (e.code === 'Escape' && service.isLatched) {
      service.clearLatch();
      return;
    }

    const newBase = qwertyOctaveShift(e.code, options.getBase());
    if (newBase !== null) {
      e.preventDefault();
      options.setBase(newBase);
      return;
    }

    const midi = qwertyCodeToMidi(e.code, options.getBase());
    if (midi === null || midi < PIANO_LOWEST || midi > PIANO_HIGHEST) return;
    e.preventDefault();
    if (service.isLatched) {
      service.toggleLatched(midi, 'qwerty');
      return;
    }
    if (down.has(e.code)) return;
    down.set(e.code, midi);
    service.press(midi, 'qwerty');
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const midi = down.get(e.code);
    if (midi === undefined) return;
    down.delete(e.code);
    service.release(midi, 'qwerty');
  };

  // Keyup never arrives if the window loses focus mid-press (e.g. Cmd+Tab): release everything.
  const onBlur = () => {
    down.clear();
    if (!service.isLatched) {
      service.releaseSource('qwerty');
      service.releaseSource('onscreen');
    }
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);
  return () => {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('blur', onBlur);
  };
}

function isButtonLike(target: EventTarget | null): boolean {
  if (!target || typeof (target as Partial<HTMLElement>).tagName !== 'string') return false;
  const el = target as HTMLElement;
  return el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button';
}
