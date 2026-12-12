import {
  isTextEntryTarget,
  qwertyCodeToMidi,
  qwertyLabelFor,
  qwertyOctaveShift,
  QWERTY_DEFAULT_BASE,
  shouldIgnoreKeyEvent,
} from './qwerty';

describe('qwerty mapping', () => {
  it('maps the home row to white keys from C and the row above to black keys', () => {
    const base = QWERTY_DEFAULT_BASE;
    expect(qwertyCodeToMidi('KeyA', base)).toBe(60);
    expect(qwertyCodeToMidi('KeyW', base)).toBe(61);
    expect(qwertyCodeToMidi('KeyD', base)).toBe(64);
    expect(qwertyCodeToMidi('KeyF', base)).toBe(65);
    expect(qwertyCodeToMidi('KeyK', base)).toBe(72);
    expect(qwertyCodeToMidi('Semicolon', base)).toBe(76);
    expect(qwertyCodeToMidi('KeyQ', base)).toBeNull();
  });

  it('shifts octaves with Z and X, clamped', () => {
    expect(qwertyOctaveShift('KeyZ', 60)).toBe(48);
    expect(qwertyOctaveShift('KeyX', 60)).toBe(72);
    expect(qwertyOctaveShift('KeyZ', 24)).toBe(24);
    expect(qwertyOctaveShift('KeyX', 96)).toBe(96);
    expect(qwertyOctaveShift('KeyA', 60)).toBeNull();
  });

  it('labels keys for the overlay', () => {
    expect(qwertyLabelFor(60, 60)).toBe('A');
    expect(qwertyLabelFor(61, 60)).toBe('W');
    expect(qwertyLabelFor(76, 60)).toBe(';');
    expect(qwertyLabelFor(59, 60)).toBeNull();
  });
});

describe('ignoring key events', () => {
  const base = { metaKey: false, ctrlKey: false, altKey: false, repeat: false };

  it('ignores shortcuts and auto-repeat', () => {
    const target = document.body;
    expect(shouldIgnoreKeyEvent({ ...base, target })).toBe(false);
    expect(shouldIgnoreKeyEvent({ ...base, target, metaKey: true })).toBe(true);
    expect(shouldIgnoreKeyEvent({ ...base, target, ctrlKey: true })).toBe(true);
    expect(shouldIgnoreKeyEvent({ ...base, target, repeat: true })).toBe(true);
  });

  it('ignores typing in text fields but not checkboxes', () => {
    const text = document.createElement('input');
    const box = document.createElement('input');
    box.type = 'checkbox';
    const area = document.createElement('textarea');
    const div = document.createElement('div');
    div.contentEditable = 'true';
    expect(isTextEntryTarget(text)).toBe(true);
    expect(isTextEntryTarget(area)).toBe(true);
    expect(isTextEntryTarget(box)).toBe(false);
    expect(isTextEntryTarget(document.createElement('select'))).toBe(true);
    expect(isTextEntryTarget(null)).toBe(false);
    expect(isTextEntryTarget(window)).toBe(false);
    // Inside a StaffEntry, letters type note names instead of playing.
    const entry = document.createElement('div');
    entry.setAttribute('data-note-entry', '');
    const inner = document.createElement('span');
    entry.append(inner);
    expect(isTextEntryTarget(entry)).toBe(true);
    expect(isTextEntryTarget(inner)).toBe(true);
  });
});
