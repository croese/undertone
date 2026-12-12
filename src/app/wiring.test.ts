import { act } from '@testing-library/react';
import { FakeMidiAccess, FakeMidiInput } from '../test/fakeMidi';
import { testServices } from '../test/renderApp';
import { useInputStore } from '../state/inputStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../state/settingsStore';
import { connectServices } from './wiring';

describe('connectServices', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
  });

  it('pushes MIDI state and events into the input store', async () => {
    const access = new FakeMidiAccess();
    const services = testServices(access);
    const disconnect = connectServices(services, window);
    await vi.waitFor(() => {
      expect(useInputStore.getState().midiStatus).toBe('ready');
    });
    const ks = new FakeMidiInput('ks', 'KeyStep 37');
    act(() => {
      access.plug(ks);
      ks.noteOn(60);
    });
    expect(useInputStore.getState()).toMatchObject({ held: [60], sounding: [60] });
    expect(useInputStore.getState().devices).toHaveLength(1);
    expect(useInputStore.getState().log[0]?.event.type).toBe('noteOn');
    disconnect();
  });

  it('echoes notes to audio when "play sound" is on, and stops them when they stop sounding', () => {
    const services = testServices('none');
    const on = vi.spyOn(services.audio, 'noteOn');
    const off = vi.spyOn(services.audio, 'noteOff');
    const disconnect = connectServices(services, window);
    services.midi.press(60, 'onscreen');
    expect(on).toHaveBeenCalledWith(60, 96);
    services.midi.release(60, 'onscreen');
    expect(off).toHaveBeenCalledWith(60);

    useSettingsStore.getState().set({ playInputSound: false });
    services.midi.press(62, 'onscreen');
    expect(on).toHaveBeenCalledTimes(1);
    disconnect();
  });

  it('applies settings to MidiService', () => {
    const services = testServices('none');
    const select = vi.spyOn(services.midi, 'selectInput');
    const configure = vi.spyOn(services.midi, 'configureCapture');
    const disconnect = connectServices(services, window);
    useSettingsStore.getState().set({ midiInputId: 'ks', captureMode: 'hold', holdMs: 500 });
    expect(select).toHaveBeenLastCalledWith('ks');
    expect(configure).toHaveBeenLastCalledWith({ mode: 'hold', holdMs: 500 });
    disconnect();
  });

  it('turning the computer keyboard off releases its notes; octave keys update the store', () => {
    const services = testServices('none');
    const disconnect = connectServices(services, window);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }));
    expect(useInputStore.getState().qwertyBase).toBe(72);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    expect(useInputStore.getState().held).toEqual([60]);
    useSettingsStore.getState().set({ qwertyEnabled: false });
    expect(useInputStore.getState().held).toEqual([]);
    disconnect();
  });
});
