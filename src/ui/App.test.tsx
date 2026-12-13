import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FakeMidiAccess, FakeMidiInput, FakeMidiOutput, fakeLoopbackPort } from '../test/fakeMidi';
import { renderApp, testServices } from '../test/renderApp';
import { connectServices } from '../app/wiring';
import { useInputStore } from '../state/inputStore';
import { useKeyStore } from '../state/keyStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../state/settingsStore';

async function setup(
  path: string,
  access: FakeMidiAccess | 'deny' | 'none' = new FakeMidiAccess(),
) {
  const services = testServices(access);
  const disconnect = connectServices(services, window);
  await act(async () => {
    await Promise.resolve();
  });
  const utils = renderApp(path, services);
  return { ...utils, disconnect, services };
}

describe('App shell', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
    useKeyStore.setState({ chosen: null, detected: null });
    useInputStore.getState().patch({ soundBlocked: false, audioStatus: 'locked' });
  });

  it('shows the logo, nav and the piano dock', async () => {
    const { disconnect } = await setup('/');
    expect(screen.getByRole('img', { name: 'Undertone' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const name of ['Home', 'Course', 'Sandbox', 'Settings']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('group', { name: /Piano keyboard/ })).toBeInTheDocument();
    disconnect();
  });

  it('navigates between pages', async () => {
    const user = userEvent.setup();
    const { disconnect } = await setup('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(nav).getByRole('link', { name: 'Course' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Course' })).toBeInTheDocument();
    await user.click(within(nav).getByRole('link', { name: 'Sandbox' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Sandbox' })).toBeInTheDocument();
    disconnect();
  });

  it('shows a 404 page for unknown routes', async () => {
    const { disconnect } = await setup('/nope');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    disconnect();
  });

  it('shows the MIDI-unavailable banner without Web MIDI, and it can be dismissed', async () => {
    const user = userEvent.setup();
    const { disconnect } = await setup('/', 'none');
    expect(screen.getByText(/MIDI isn’t available in this browser/)).toBeInTheDocument();
    expect(screen.getByText('✕ No MIDI')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss MIDI notice' }));
    expect(screen.queryByText(/MIDI isn’t available/)).not.toBeInTheDocument();
    disconnect();
  });

  it('shows a retry banner when MIDI permission is denied', async () => {
    const { disconnect } = await setup('/', 'deny');
    expect(screen.getByText(/MIDI access was blocked/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' }).length).toBeGreaterThan(0);
    disconnect();
  });

  it('lights the on-screen keyboard from a MIDI keyboard (KeyStep acceptance, faked)', async () => {
    const access = new FakeMidiAccess();
    const { container, disconnect } = await setup('/sandbox', access);
    const ks = new FakeMidiInput('ks', 'KeyStep 37', 'Arturia');
    act(() => {
      access.plug(ks);
      ks.noteOn(60);
      ks.noteOn(64);
    });
    expect(container.querySelector('[data-midi="60"]')).toHaveAttribute('data-state', 'held');
    // The Live Namer names what's held: C–E is a major 3rd.
    expect(screen.getByTestId('interval')).toHaveTextContent('M3');
    expect(screen.getByText('● MIDI: 1 device')).toBeInTheDocument();
    act(() => {
      ks.noteOff(60);
      ks.noteOff(64);
    });
    expect(screen.getByText(/Hold some notes/)).toBeInTheDocument();
    disconnect();
  });

  it('prompts to turn on sound when a MIDI note arrives while audio is locked', async () => {
    const user = userEvent.setup();
    const access = new FakeMidiAccess();
    const { services, disconnect } = await setup('/', access);
    const unlock = vi.spyOn(services.audio, 'unlock').mockResolvedValue();
    expect(screen.queryByText(/click anywhere/i)).not.toBeInTheDocument();
    const ks = new FakeMidiInput('ks', 'KeyStep 37');
    act(() => {
      access.plug(ks);
      ks.noteOn(60);
    });
    expect(screen.getByText(/Sound is off: click anywhere/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Turn on sound' }));
    expect(unlock).toHaveBeenCalled();
    act(() => {
      useInputStore.getState().patch({ soundBlocked: false });
    });
    expect(screen.queryByText(/click anywhere/i)).not.toBeInTheDocument();
    disconnect();
  });

  it('the sound prompt offers a retry when audio could not start', async () => {
    const { disconnect } = await setup('/', 'none');
    act(() => {
      useInputStore.getState().patch({ soundBlocked: true, audioStatus: 'unavailable' });
    });
    expect(screen.getByText(/Sound couldn’t start/)).toBeInTheDocument();
    act(() => {
      useInputStore.getState().patch({ soundBlocked: false, audioStatus: 'locked' });
    });
    disconnect();
  });

  it('works without MIDI: mouse and computer keyboard play the same notes', async () => {
    const { container, disconnect } = await setup('/sandbox', 'none');
    const c4 = container.querySelector<HTMLElement>('[data-midi="60"]');
    if (!c4) throw new Error('missing key');
    fireEvent.pointerDown(c4, { pointerId: 1, button: 0 });
    expect(c4).toHaveAttribute('data-state', 'held');
    fireEvent.pointerUp(c4, { pointerId: 1 });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    });
    expect(container.querySelector('[data-midi="64"]')).toHaveAttribute('data-state', 'held');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    });
    disconnect();
  });

  it('latch mode: build a chord with clicks and submit it', async () => {
    const user = userEvent.setup();
    const { container, disconnect } = await setup('/sandbox', 'none');
    await user.click(screen.getByRole('button', { name: /Latch off/ }));
    for (const m of [60, 64, 67]) {
      const el = container.querySelector<HTMLElement>(`[data-midi="${m}"]`);
      if (!el) throw new Error('missing key');
      fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
    }
    expect(container.querySelector('[data-midi="64"]')).toHaveAttribute('data-state', 'latched');
    expect(screen.getByText(/A MIDI keyboard plays normally/)).toBeInTheDocument();
    expect(screen.getByTestId('chord-symbol')).toHaveTextContent('C');
    await user.click(screen.getByRole('button', { name: /Submit/ }));
    expect(screen.getByText(/Hold some notes/)).toBeInTheDocument();
    expect(container.querySelector('[data-midi="64"]')).toHaveAttribute('data-state', 'idle');
    disconnect();
  });
});

describe('Settings page', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
    useKeyStore.setState({ chosen: null, detected: null });
    useInputStore.getState().patch({ soundBlocked: false, audioStatus: 'locked' });
  });

  it('lists devices and remembers the chosen one', async () => {
    const user = userEvent.setup();
    const access = new FakeMidiAccess();
    access.inputs.set('ks', new FakeMidiInput('ks', 'KeyStep 37', 'Arturia'));
    const { disconnect } = await setup('/settings', access);
    const select = screen.getByLabelText('Input device');
    await user.selectOptions(select, 'ks');
    expect(useSettingsStore.getState().midiInputId).toBe('ks');
    expect(screen.getByText(/1 device connected/)).toBeInTheDocument();
    disconnect();
  });

  it("leaves out the MIDI output's own input, and warns if it's chosen", async () => {
    const user = userEvent.setup();
    const access = new FakeMidiAccess();
    const iac = fakeLoopbackPort('iac', 'IAC Driver Bus 1');
    access.inputs.set('ks', new FakeMidiInput('ks', 'KeyStep 37', 'Arturia'));
    access.inputs.set(iac.input.id, iac.input);
    access.outputs.set(iac.output.id, iac.output);
    const { disconnect } = await setup('/settings', access);
    expect(screen.getByText(/Listening to all of them\./)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Output device'), 'iac-out');
    expect(
      screen.getByText(/all of them except IAC Driver Bus 1, which is your MIDI output/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    await user.selectOptions(screen.getByLabelText('Input device'), 'iac-in');
    expect(screen.getByRole('alert')).toHaveTextContent(/also your MIDI output/);
    await user.selectOptions(screen.getByLabelText('Input device'), 'ks');
    expect(screen.queryByRole('alert')).toBeNull();
    disconnect();
  });

  it('MIDI output: choose a device, channel and route, and send a test note', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    const access = new FakeMidiAccess();
    const out = new FakeMidiOutput('iac', 'IAC Bus 1', 'Apple');
    access.outputs.set('iac', out);
    const { disconnect } = await setup('/settings', access);
    const section = screen.getByRole('region', { name: 'MIDI output' });
    const test = within(section).getByRole('button', { name: /Send test note/ });
    expect(test).toBeDisabled();
    await user.click(within(section).getByLabelText('MIDI output only'));
    expect(within(section).getByText(/Choose an output device/)).toBeInTheDocument();
    await user.selectOptions(within(section).getByLabelText('Output device'), 'iac');
    await user.selectOptions(within(section).getByLabelText('Channel'), '10');
    expect(useSettingsStore.getState()).toMatchObject({
      midiOutputId: 'iac',
      midiOutputChannel: 10,
      playbackOutput: 'midi',
    });
    expect(useInputStore.getState().playbackToMidi).toBe(true);
    await user.click(test);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(out.sent).toEqual([
      [0x99, 60, 90],
      [0x89, 60, 0],
    ]);
    await user.click(within(section).getByLabelText(/Also send what I play/));
    expect(within(section).getByText(/turn its Local Control off/)).toBeInTheDocument();
    disconnect();
    vi.useRealTimers();
  });

  it('shows whether progress is kept, and can ask the browser to keep it', async () => {
    let persisted = false;
    const persist = vi.fn(() => {
      persisted = true;
      return Promise.resolve(true);
    });
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persisted: () => Promise.resolve(persisted),
        persist,
        estimate: () => Promise.resolve({ usage: 150 * 1024, quota: 1e9 }),
      },
    });
    const user = userEvent.setup();
    const { disconnect } = await setup('/settings', 'none');
    const section = screen.getByRole('region', { name: 'Your progress' });
    expect(await within(section).findByText(/Not protected yet/)).toBeInTheDocument();
    expect(within(section).getByText(/It uses 150 KB\./)).toBeInTheDocument();
    await user.click(within(section).getByRole('button', { name: 'Ask the browser to keep it' }));
    expect(await within(section).findByText(/✓ Kept/)).toBeInTheDocument();
    expect(persist).toHaveBeenCalledTimes(1);
    disconnect();
    Reflect.deleteProperty(navigator, 'storage');
  });

  it('says so when the browser has no storage manager', async () => {
    const { disconnect } = await setup('/settings', 'none');
    const section = screen.getByRole('region', { name: 'Your progress' });
    expect(await within(section).findByText(/can’t promise to keep it/)).toBeInTheDocument();
    disconnect();
  });

  it('runs the middle C check', async () => {
    const user = userEvent.setup();
    const { services, disconnect } = await setup('/settings', 'none');
    await user.click(screen.getByRole('button', { name: 'Start check' }));
    act(() => {
      services.midi.press(48, 'midi');
    });
    expect(screen.getByText(/You pressed C3, 1 octave below middle C/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start check' }));
    act(() => {
      services.midi.press(60, 'midi');
    });
    expect(screen.getByText(/That’s middle C/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start check' }));
    act(() => {
      services.midi.press(62, 'qwerty');
    });
    expect(screen.getByText(/not a C/)).toBeInTheDocument();
    disconnect();
  });

  it('changes input, capture, sound and theme settings', async () => {
    const user = userEvent.setup();
    const { services, disconnect } = await setup('/settings', 'none');
    await user.click(screen.getByLabelText(/Play sound for my keyboard/));
    expect(useSettingsStore.getState().playInputSound).toBe(false);
    await user.click(screen.getByLabelText(/Show computer-key labels/));
    expect(useSettingsStore.getState().showQwertyLabels).toBe(false);
    await user.click(screen.getByLabelText(/Use the computer keyboard/));
    expect(useSettingsStore.getState().qwertyEnabled).toBe(false);
    await user.click(screen.getByLabelText(/On hold/));
    expect(useSettingsStore.getState().captureMode).toBe('hold');
    const hold = screen.getByLabelText('Hold time (ms)');
    fireEvent.change(hold, { target: { value: '500' } });
    expect(useSettingsStore.getState().holdMs).toBe(500);
    await user.selectOptions(screen.getByLabelText('Theme'), 'dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    const unlock = vi.spyOn(services.audio, 'unlock').mockResolvedValue();
    const play = vi.spyOn(services.audio, 'playChord').mockImplementation(() => undefined);
    await user.click(screen.getByRole('button', { name: /Play test chord/ }));
    expect(unlock).toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(play).toHaveBeenCalledWith([60, 64, 67, 72]);
    });
    disconnect();
  });

  it('shows events in the input monitor and clears them', async () => {
    const user = userEvent.setup();
    const { services, disconnect } = await setup('/settings', 'none');
    act(() => {
      services.midi.press(60, 'onscreen');
      services.midi.release(60, 'onscreen');
    });
    const monitor = screen.getByRole('list', { name: /Recent input events/ });
    expect(within(monitor).getByText(/Note on\s+C4 \(60\) vel 96/)).toBeInTheDocument();
    expect(within(monitor).getByText(/Chord\s+C4/)).toBeInTheDocument();
    await user.click(
      within(monitor.parentElement as HTMLElement).getByRole('button', { name: 'Clear' }),
    );
    expect(screen.getByText(/Play something/)).toBeInTheDocument();
    disconnect();
  });
});
