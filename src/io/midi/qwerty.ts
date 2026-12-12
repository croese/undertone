/**
 * Computer keyboard as a piano, DAW-style (PLAN §1 input options).
 *
 * The home row plays white keys and the row above plays black keys, the layout Ableton, Logic and
 * others use:
 *
 *     W E   T Y U   O P        ← black keys
 *    A S D F G H J K L ;       ← white keys:  C D E F G A B C D E
 *    Z = octave down, X = octave up
 *
 * We match on `KeyboardEvent.code` (the physical key position), not `key` (the character), so the
 * layout works the same on AZERTY/QWERTZ keyboards and with Shift or Caps Lock on.
 */

/** Semitone offset from the base C for each physical key. */
export const QWERTY_NOTE_OFFSETS: Readonly<Record<string, number>> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
  KeyO: 13,
  KeyL: 14,
  KeyP: 15,
  Semicolon: 16,
};

export const QWERTY_OCTAVE_DOWN = 'KeyZ';
export const QWERTY_OCTAVE_UP = 'KeyX';

/** Default base: middle C (C4 = 60), so A plays middle C. */
export const QWERTY_DEFAULT_BASE = 60;
export const QWERTY_MIN_BASE = 24; // C1
export const QWERTY_MAX_BASE = 96; // C7 (the top keys then reach E8, clamped by the caller to 108)

/** MIDI note for a physical key at the given base C, or null if the key isn't a piano key. */
export function qwertyCodeToMidi(code: string, base: number): number | null {
  const offset = QWERTY_NOTE_OFFSETS[code];
  return offset === undefined ? null : base + offset;
}

/** New base after an octave-shift key, clamped to the allowed range. Returns null for other keys. */
export function qwertyOctaveShift(code: string, base: number): number | null {
  if (code === QWERTY_OCTAVE_DOWN) return Math.max(QWERTY_MIN_BASE, base - 12);
  if (code === QWERTY_OCTAVE_UP) return Math.min(QWERTY_MAX_BASE, base + 12);
  return null;
}

/** Label to print on a piano key for the overlay, e.g. 60 → "A" at base 60. */
export function qwertyLabelFor(midi: number, base: number): string | null {
  const offset = midi - base;
  for (const [code, o] of Object.entries(QWERTY_NOTE_OFFSETS)) {
    if (o === offset) return code === 'Semicolon' ? ';' : code.replace('Key', '');
  }
  return null;
}

/**
 * Whether a keyboard event should be ignored by the QWERTY piano: typing in a form field, using a
 * shortcut (Cmd/Ctrl/Alt), or key auto-repeat.
 */
export function shouldIgnoreKeyEvent(e: {
  target: EventTarget | null;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  repeat?: boolean;
}): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return true;
  return isTextEntryTarget(e.target);
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Partial<HTMLElement>).tagName !== 'string') return false;
  const el = target as HTMLElement;
  if (el.isContentEditable) return true;
  // StaffEntry: letters type note names there, so the piano pauses (DECISIONS.md, M1).
  if (typeof el.closest === 'function' && el.closest('[data-note-entry]')) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range'].includes(type);
  }
  return false;
}
