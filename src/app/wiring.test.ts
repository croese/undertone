import { act } from '@testing-library/react';
import { FakeMidiAccess, FakeMidiInput, FakeMidiOutput, fakeLoopbackPort } from '../test/fakeMidi';
import { testServices } from '../test/renderApp';
import { formatKey } from '../engine/key';
import { useInputStore } from '../state/inputStore';
import { useKeyStore } from '../state/keyStore';
import { useProgressStore } from '../state/progressStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../state/settingsStore';
import { fakeAudio } from '../test/fakeTone';
import { MidiService } from '../io/midi/MidiService';
import { manualTimers } from '../test/manualTimers';
import { audioNeedsGesture, connectServices, preloadAudioWhenIdle } from './wiring';

describe('connectServices', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
    useInputStore.getState().patch({ soundBlocked: false, audioStatus: 'locked' });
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

  it('asks for a click when a MIDI note arrives while sound is locked, and clears once it starts', async () => {
    const { audio } = fakeAudio();
    const midi = new MidiService(manualTimers(), undefined);
    const disconnect = connectServices({ midi, audio }, window);
    expect(useInputStore.getState().soundBlocked).toBe(false);

    midi.press(60, 'onscreen'); // on-screen/computer keys are gestures themselves: no prompt
    expect(useInputStore.getState().soundBlocked).toBe(false);
    midi.release(60, 'onscreen');

    midi.press(62, 'midi');
    expect(useInputStore.getState().soundBlocked).toBe(true);

    await audio.unlock();
    expect(useInputStore.getState()).toMatchObject({ soundBlocked: false, audioStatus: 'loading' });
    disconnect();
  });

  it('no prompt when "play sound" is off', () => {
    useSettingsStore.getState().set({ playInputSound: false });
    const { audio } = fakeAudio();
    const midi = new MidiService(manualTimers(), undefined);
    const disconnect = connectServices({ midi, audio }, window);
    midi.press(62, 'midi');
    expect(useInputStore.getState().soundBlocked).toBe(false);
    disconnect();
  });

  it('detects the key from played notes into keyStore', () => {
    useKeyStore.setState({ chosen: null, detected: null });
    const services = testServices('none');
    const disconnect = connectServices(services, window);
    for (const m of [70, 72, 74, 75, 77, 79, 81, 82, 77, 70]) {
      services.midi.press(m, 'onscreen');
      services.midi.release(m, 'onscreen');
    }
    const detected = useKeyStore.getState().detected;
    expect(detected && formatKey(detected)).toBe('B♭ major');
    // Another confirming note keeps the same object (no needless re-renders).
    services.midi.press(74, 'onscreen');
    expect(useKeyStore.getState().detected).toBe(detected);
    disconnect();
  });

  it('audioNeedsGesture: locked and unavailable need a click', () => {
    expect(audioNeedsGesture('locked')).toBe(true);
    expect(audioNeedsGesture('unavailable')).toBe(true);
    expect(audioNeedsGesture('loading')).toBe(false);
    expect(audioNeedsGesture('sampler')).toBe(false);
  });
});

describe('preloadAudioWhenIdle', () => {
  it('uses requestIdleCallback when available, and can be cancelled', () => {
    const { audio } = fakeAudio();
    const preload = vi.spyOn(audio, 'preload');
    let idle: (() => void) | undefined;
    const cancelIdle = vi.fn();
    const win = {
      requestIdleCallback: (cb: () => void) => {
        idle = cb;
        return 7;
      },
      cancelIdleCallback: cancelIdle,
    } as unknown as Window;
    const cancel = preloadAudioWhenIdle(audio, win);
    expect(preload).not.toHaveBeenCalled();
    idle?.();
    expect(preload).toHaveBeenCalledOnce();
    cancel();
    expect(cancelIdle).toHaveBeenCalledWith(7);
  });

  it('falls back to a short timeout (Safari has no requestIdleCallback)', () => {
    vi.useFakeTimers();
    const { audio } = fakeAudio();
    const preload = vi.spyOn(audio, 'preload');
    const win = {
      setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
      clearTimeout: (id: number) => {
        clearTimeout(id);
      },
    } as unknown as Window;
    preloadAudioWhenIdle(audio, win);
    vi.advanceTimersByTime(200);
    expect(preload).toHaveBeenCalledOnce();
    const cancel = preloadAudioWhenIdle(audio, win);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(preload).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});

describe('connectServices: MIDI output', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().patch({ playbackToMidi: false, outputConnected: false });
  });

  async function connected() {
    const access = new FakeMidiAccess();
    const out = new FakeMidiOutput('iac', 'IAC Bus 1');
    access.plugOutput(out);
    const services = testServices(access);
    const route = vi.spyOn(services.audio, 'setPlaybackRoute');
    const disconnect = connectServices(services, window);
    await vi.waitFor(() => {
      expect(useInputStore.getState().midiStatus).toBe('ready');
    });
    return { access, out, services, route, disconnect };
  }

  it('routes app playback to the chosen output on its channel, falling back when unplugged', async () => {
    const { access, out, services, route, disconnect } = await connected();
    expect(route).toHaveBeenLastCalledWith({ builtIn: true, sink: null });
    act(() => {
      useSettingsStore
        .getState()
        .set({ midiOutputId: 'iac', playbackOutput: 'midi', midiOutputChannel: 5 });
    });
    expect(useInputStore.getState()).toMatchObject({ outputConnected: true, playbackToMidi: true });
    expect(route.mock.lastCall?.[0].builtIn).toBe(false);
    services.audio.playChord([60], 0.01);
    expect(out.sent).toEqual([[0x94, 60, 90]]);

    act(() => {
      access.unplug('iac');
    });
    expect(useInputStore.getState().playbackToMidi).toBe(false);
    expect(route).toHaveBeenLastCalledWith({ builtIn: true, sink: null });
    disconnect();
  });

  it('plays on both when chosen', async () => {
    const { route, disconnect } = await connected();
    act(() => {
      useSettingsStore.getState().set({ midiOutputId: 'iac', playbackOutput: 'both' });
    });
    expect(route.mock.lastCall?.[0].builtIn).toBe(true);
    expect(route.mock.lastCall?.[0].sink).not.toBeNull();
    disconnect();
  });

  it('echoes the keyboard to the output only when asked', async () => {
    const { out, services, disconnect } = await connected();
    act(() => {
      useSettingsStore.getState().set({ midiOutputId: 'iac' });
    });
    services.midi.press(60, 'onscreen');
    services.midi.release(60, 'onscreen');
    expect(out.sent).toEqual([]);
    act(() => {
      useSettingsStore.getState().set({ midiEchoInput: true, midiOutputChannel: 2 });
    });
    services.midi.press(62, 'onscreen');
    services.midi.setSustain(true, 'onscreen');
    expect(out.sent).toEqual([
      [0x91, 62, 96],
      [0xb1, 64, 127],
    ]);
    // Turning echo off ends what it started.
    act(() => {
      useSettingsStore.getState().set({ midiEchoInput: false });
    });
    expect(out.sent.slice(2)).toEqual([
      [0x81, 62, 0],
      [0xb1, 64, 0],
    ]);
    services.midi.release(62, 'onscreen');
    disconnect();
  });
});

describe('connectServices: loopback MIDI port (IAC Driver)', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
  });

  async function withIac() {
    const access = new FakeMidiAccess();
    const iac = fakeLoopbackPort('iac', 'IAC Driver Bus 1');
    access.plug(iac.input);
    access.plugOutput(iac.output);
    const services = testServices(access);
    const piano = vi.spyOn(services.audio, 'noteOn');
    const disconnect = connectServices(services, window);
    await vi.waitFor(() => {
      expect(useInputStore.getState().midiStatus).toBe('ready');
    });
    return { iac, services, piano, disconnect };
  }

  const midiEvents = () => useInputStore.getState().log.filter((l) => l.event.source === 'midi');

  it("doesn't hear its own playback as input when listening to all inputs", async () => {
    const { iac, services, piano, disconnect } = await withIac();
    act(() => {
      useSettingsStore.getState().set({ midiOutputId: 'iac-out', playbackOutput: 'midi' });
    });
    expect(useInputStore.getState().ignoredInputs.map((d) => d.name)).toEqual(['IAC Driver Bus 1']);
    act(() => {
      services.audio.playChord([60, 64, 67], 0.01);
    });
    expect(iac.output.sent.filter((m) => m[0] === 0x90)).toHaveLength(3);
    expect(midiEvents()).toEqual([]);
    expect(piano).not.toHaveBeenCalled();
    disconnect();
  });

  it('chosen explicitly: flags it in the store and still drops the echoes', async () => {
    const { services, piano, disconnect } = await withIac();
    act(() => {
      useSettingsStore
        .getState()
        .set({ midiOutputId: 'iac-out', midiInputId: 'iac-in', playbackOutput: 'midi' });
    });
    expect(useInputStore.getState().inputLoopsBack).toBe(true);
    act(() => {
      services.audio.playChord([60, 64, 67], 0.01);
    });
    expect(midiEvents()).toEqual([]);
    expect(piano).not.toHaveBeenCalled();
    disconnect();
  });
});

describe('connectServices: persistent storage', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'storage');
  });

  it('asks the browser to keep the database once, after the first saved session', async () => {
    const persist = vi.fn(() => Promise.resolve(true));
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persisted: () => Promise.resolve(false), persist, estimate: vi.fn() },
    });
    useProgressStore.setState({ loaded: false, items: new Map(), focusSessions: [] });
    const disconnect = connectServices(testServices('none'), window);
    // Loading progress isn't a reason to ask.
    act(() => {
      useProgressStore.setState({ loaded: true, items: new Map() });
    });
    await Promise.resolve();
    expect(persist).not.toHaveBeenCalled();
    act(() => {
      useProgressStore.setState({ items: new Map() });
    });
    await vi.waitFor(() => {
      expect(persist).toHaveBeenCalledTimes(1);
    });
    act(() => {
      useProgressStore.setState({ focusSessions: [] });
    });
    await Promise.resolve();
    expect(persist).toHaveBeenCalledTimes(1);
    disconnect();
  });
});
