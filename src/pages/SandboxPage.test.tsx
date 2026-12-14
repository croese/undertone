import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { connectServices } from '../app/wiring';
import { useInputStore } from '../state/inputStore';
import { useKeyStore } from '../state/keyStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../state/settingsStore';
import { renderApp, testServices } from '../test/renderApp';

async function setup() {
  const services = testServices('none');
  const disconnect = connectServices(services, window);
  await act(async () => {
    await Promise.resolve();
  });
  const utils = renderApp('/sandbox', services);
  const hold = (...midis: number[]) => {
    act(() => {
      for (const m of midis) services.midi.press(m, 'midi');
    });
  };
  const release = (...midis: number[]) => {
    act(() => {
      for (const m of midis) services.midi.release(m, 'midi');
    });
  };
  return { ...utils, services, disconnect, hold, release };
}

describe('Sandbox Live Namer', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
    useKeyStore.setState({ chosen: null, detected: null });
  });

  it('M1 acceptance: holding E♭–G–B♭ in B♭ major shows "E♭ — IV"', async () => {
    const user = userEvent.setup();
    const { hold, disconnect } = await setup();
    await user.selectOptions(screen.getByLabelText('Key'), 'B♭-major');
    hold(63, 67, 70);
    expect(screen.getByTestId('chord-symbol')).toHaveTextContent('E♭');
    expect(screen.getByLabelText('IV')).toBeInTheDocument();
    expect(screen.getByText(/E♭ major triad, root position/)).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Grand staff, B♭ major: E♭4 G4 B♭4/ }),
    ).toBeInTheDocument();
    disconnect();
  });

  it('the dock spells with the same key as the Live Namer', async () => {
    const user = userEvent.setup();
    const { hold, disconnect } = await setup();
    await user.selectOptions(screen.getByLabelText('Key'), 'G♯-minor');
    hold(63, 67, 70);
    expect(screen.getByText(/Playing: D♯4 F𝄪4 A♯4/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Key'), 'B♭-major');
    expect(screen.getByText(/Playing: E♭4 G4 B♭4/)).toBeInTheDocument();
    disconnect();
  });

  it('M1 acceptance: in g♯ minor the same keys are spelled with D♯ (V)', async () => {
    const user = userEvent.setup();
    const { hold, disconnect } = await setup();
    await user.selectOptions(screen.getByLabelText('Key'), 'G♯-minor');
    hold(63, 67, 70);
    expect(screen.getByTestId('chord-symbol')).toHaveTextContent('D♯');
    expect(screen.getByLabelText('V')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /D♯4 F𝄪4 A♯4/ })).toBeInTheDocument();
    disconnect();
  });

  it('names single notes, intervals, other readings and non-diatonic chords', async () => {
    const user = userEvent.setup();
    const { hold, release, disconnect } = await setup();
    // Fix the key, so auto-detect doesn't move it while we play.
    await user.selectOptions(screen.getByLabelText('Key'), 'C-major');
    hold(67);
    expect(screen.getByText('The dominant in C major.')).toBeInTheDocument();
    release(67);
    hold(60, 76);
    expect(screen.getByTestId('interval')).toHaveTextContent('M10');
    expect(screen.getByText(/compound M3/)).toBeInTheDocument();
    release(60, 76);
    hold(60, 62, 67);
    expect(screen.getByText('Could also be read as')).toBeInTheDocument();
    expect(screen.getByText('Gsus4/C')).toBeInTheDocument();
    release(60, 62, 67);
    hold(62, 66, 69);
    expect(screen.getByLabelText('V/V')).toBeInTheDocument(); // a secondary dominant (M6a)
    release(62, 66, 69);
    hold(66, 70, 73);
    expect(screen.getByText('not diatonic in C major')).toBeInTheDocument();
    release(66, 70, 73);
    hold(60, 61, 62);
    expect(screen.getByText(/not a triad or seventh chord/)).toBeInTheDocument();
    release(60, 61, 62);
    hold(66);
    expect(screen.getByText("Not in C major's scale.")).toBeInTheDocument();
    release(66);
    hold(55, 59, 65);
    expect(screen.getByText(/5th omitted/)).toBeInTheDocument();
    disconnect();
  });

  it('auto-detects the key from recent notes', async () => {
    const { hold, release, disconnect } = await setup();
    for (const m of [70, 72, 74, 75, 77, 79, 81, 82, 77, 70]) {
      hold(m);
      release(m);
    }
    expect(screen.getByRole('option', { name: /detected: B♭ major/ })).toBeInTheDocument();
    disconnect();
  });

  it('StaffEntry: type note names (the computer piano pauses) and see them named', async () => {
    const { container, disconnect } = await setup();
    const entry = screen.getByRole('group', { name: 'Staff entry' });
    act(() => {
      entry.focus();
    });
    expect(screen.getByTestId('qwerty-paused')).toBeInTheDocument();
    for (const key of ['c', 'e', 'g'])
      fireEvent.keyDown(entry, { key, code: `Key${key.toUpperCase()}` });
    expect(screen.getByTestId('written-name')).toHaveTextContent('C — I');
    // The letters didn't play the piano.
    expect(container.querySelector('[data-midi="64"]')).toHaveAttribute('data-state', 'idle');
    fireEvent.keyDown(entry, { key: 'z', metaKey: true });
    // Undo removes the G: two notes aren't a chord, so they're listed as written.
    expect(screen.queryByTestId('written-name')).not.toBeInTheDocument();
    expect(screen.getByText('C5 E5')).toBeInTheDocument();
    act(() => {
      entry.blur();
    });
    disconnect();
  });

  it('StaffEntry: notes played while it is focused are written, spelled for the key', async () => {
    const user = userEvent.setup();
    const { hold, release, disconnect } = await setup();
    await user.selectOptions(screen.getByLabelText('Key'), 'G♯-minor');
    const entry = screen.getByRole('group', { name: 'Staff entry' });
    act(() => {
      entry.focus();
    });
    hold(63, 67, 70);
    release(63, 67, 70);
    expect(screen.getByTestId('written-name')).toHaveTextContent('D♯ — V');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByTestId('written-name')).not.toBeInTheDocument();
    disconnect();
  });

  it('has tabs for the circle of fifths and the chord ladder, sharing the key', async () => {
    const user = userEvent.setup();
    const { disconnect, router } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Circle of fifths' }));
    expect(router.state.location.search).toBe('?tab=circle');
    await user.click(screen.getByRole('button', { name: /^A major/ }));
    expect(screen.getByLabelText('Key')).toHaveValue('A-major');
    await user.click(screen.getByRole('tab', { name: 'Chord ladder' }));
    expect(screen.getByRole('tab', { name: 'Chord ladder' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('list', { name: 'Chords in A major' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Live Namer' }));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('heading', { name: 'Now playing' })).toBeInTheDocument();
    disconnect();
  });

  it('MIDI export: the last chord held stays exportable after release', async () => {
    const { hold, release, disconnect } = await setup();
    expect(screen.getByRole('button', { name: 'Save as MIDI: Chord' })).toBeDisabled();
    hold(60, 64, 67);
    release(60, 64, 67);
    const button = screen.getByRole('button', { name: 'Save as MIDI: C' });
    expect(button).toBeEnabled();
    expect(button).toHaveTextContent('MIDI: C');
    disconnect();
  });

  it('MIDI export: the recorder takes what is played between Record and Stop', async () => {
    const user = userEvent.setup();
    const { hold, release, disconnect } = await setup();
    hold(60);
    release(60); // before Record: not in the take
    await user.click(screen.getByRole('button', { name: /Record/ }));
    expect(screen.getByText('Recording: play something')).toBeInTheDocument();
    hold(62);
    release(62);
    hold(64, 67);
    expect(screen.getByText('Recording: 3 notes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Stop/ }));
    expect(screen.getByText(/^Take: 3 notes, \d+\.\d s$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as MIDI: Sandbox take 1' })).toBeEnabled();
    release(64, 67);
    disconnect();
  });

  it("MIDI export: the circle saves its key's I–IV–V–I and the ladder its chords", async () => {
    const user = userEvent.setup();
    const { disconnect } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Circle of fifths' }));
    await user.click(screen.getByRole('button', { name: /^D major/ }));
    expect(
      screen.getByRole('button', { name: 'Save as MIDI: I–IV–V–I in D major' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Chord ladder' }));
    expect(
      screen.getByRole('button', { name: 'Save as MIDI: Diatonic triads in D major' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^V: A,/ }));
    expect(
      screen.getByRole('button', { name: 'Save as MIDI: V (A) in D major' }),
    ).toBeInTheDocument();
    disconnect();
  });
});
