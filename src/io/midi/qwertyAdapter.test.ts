import { manualTimers } from '../../test/manualTimers';
import { MidiService } from './MidiService';
import { attachQwertyPiano } from './qwertyAdapter';

function setup(enabled = true) {
  const service = new MidiService(manualTimers(), undefined);
  let base = 60;
  const detach = attachQwertyPiano(window, service, {
    isEnabled: () => enabled,
    getBase: () => base,
    setBase: (b) => {
      base = b;
    },
  });
  const key = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, ...init }));
  return { service, detach, key, base: () => base };
}

describe('attachQwertyPiano', () => {
  it('plays notes while keys are held', () => {
    const { service, key, detach } = setup();
    key('keydown', 'KeyA');
    key('keydown', 'KeyD');
    expect(service.snapshot().held).toEqual([60, 64]);
    key('keyup', 'KeyA');
    expect(service.snapshot().held).toEqual([64]);
    detach();
  });

  it('ignores auto-repeat and modifier shortcuts', () => {
    const { service, key, detach } = setup();
    key('keydown', 'KeyA', { metaKey: true });
    expect(service.snapshot().held).toEqual([]);
    key('keydown', 'KeyA');
    key('keydown', 'KeyA', { repeat: true });
    key('keyup', 'KeyA');
    expect(service.snapshot().held).toEqual([]);
    detach();
  });

  it('shifts octave with Z/X and releases the note that was started', () => {
    const { service, key, base, detach } = setup();
    key('keydown', 'KeyA');
    key('keydown', 'KeyX');
    expect(base()).toBe(72);
    key('keyup', 'KeyA');
    expect(service.snapshot().held).toEqual([]);
    key('keydown', 'KeyA');
    expect(service.snapshot().held).toEqual([72]);
    detach();
  });

  it('does nothing when disabled', () => {
    const { service, key, detach } = setup(false);
    key('keydown', 'KeyA');
    expect(service.snapshot().held).toEqual([]);
    detach();
  });

  it('in latch mode toggles keys; Enter submits and Escape clears', () => {
    const { service, key, detach } = setup();
    const chords: number[][] = [];
    service.subscribe((e) => {
      if (e.type === 'chord') chords.push(e.midis);
    });
    service.setLatch(true);
    key('keydown', 'KeyA');
    key('keyup', 'KeyA');
    key('keydown', 'KeyD');
    expect(service.snapshot().latched).toEqual([60, 64]);
    key('keydown', 'Enter');
    expect(chords).toEqual([[60, 64]]);
    key('keydown', 'KeyG');
    key('keydown', 'Escape');
    expect(service.snapshot().latched).toEqual([]);
    detach();
  });

  it('Enter on a focused button is left to the button', () => {
    const { service, detach } = setup();
    service.setLatch(true);
    service.toggleLatched(60, 'qwerty');
    const button = document.createElement('button');
    document.body.append(button);
    button.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
    expect(service.snapshot().latched).toEqual([60]);
    button.remove();
    detach();
  });

  it('releases everything when the window loses focus', () => {
    const { service, key, detach } = setup();
    key('keydown', 'KeyA');
    service.press(62, 'onscreen');
    window.dispatchEvent(new Event('blur'));
    expect(service.snapshot().held).toEqual([]);
    detach();
  });
});
