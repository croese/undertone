import { act, fireEvent, screen, within } from '@testing-library/react';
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

describe('Sandbox progression builder', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useInputStore.getState().clearLog();
    useKeyStore.setState({ chosen: null, detected: null });
  });

  async function openBuilder() {
    const services = testServices('none');
    const disconnect = connectServices(services, window);
    await act(async () => {
      await Promise.resolve();
    });
    renderApp('/sandbox?tab=progression', services);
    const chordNames = () =>
      within(screen.getByRole('list', { name: 'Chords' }))
        .getAllByRole('button', { name: /^Play / })
        .map((b) => b.getAttribute('aria-label')?.replace('Play ', ''));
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
    return { disconnect, chordNames, hold, release };
  }

  it('reads typed numerals, shows functions and flags steps against the flowchart', async () => {
    const user = userEvent.setup();
    const { disconnect, chordNames } = await openBuilder();
    expect(chordNames()).toEqual(['I', 'vi', 'ii6', 'V7', 'I']);
    expect(screen.getByTestId('flow')).toHaveTextContent(
      'Every step follows the harmonic flowchart',
    );

    const input = screen.getByLabelText('Progression');
    await user.clear(input);
    await user.type(input, 'I V IV V7/V V:2');
    expect(chordNames()).toEqual(['I', 'V', 'IV', 'V7/V', 'V']);
    expect(screen.getByTestId('flow')).toHaveTextContent(
      'V → IV goes against the usual flow (dominant → pre-dominant).',
    );
    expect(screen.getByRole('button', { name: 'Play V7/V' })).toHaveTextContent('D7');
    expect(screen.getByRole('button', { name: 'Play V7/V' })).toHaveTextContent('dominant');
    expect(screen.getByRole('button', { name: 'Play IV' })).toHaveTextContent('pre-dominant');

    await user.type(input, ' X');
    expect(screen.getByRole('alert')).toHaveTextContent(`"X" isn't a Roman numeral`);
    expect(chordNames()).toHaveLength(5); // the last good progression stays
    disconnect();
  });

  it('adds chords from the palette, marking the usual next ones, and removes them', async () => {
    const user = userEvent.setup();
    const { disconnect, chordNames } = await openBuilder();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    const triads = () => within(screen.getByRole('group', { name: 'Triads' }));
    await user.click(triads().getByRole('button', { name: 'I' }));
    // I can go anywhere, so nothing is marked.
    expect(screen.getByText('After the tonic, the flowchart can go to any chord.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /usual next/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(triads().getByRole('button', { name: 'ii' }));
    // After ii the flowchart goes to V or vii°.
    expect(triads().getByRole('button', { name: 'ii' })).toBeInTheDocument(); // a repeat isn't marked
    expect(triads().getByRole('button', { name: 'V (usual next)' })).toBeInTheDocument();
    expect(triads().getByRole('button', { name: 'vi' })).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('group', { name: 'Secondary dominants' })).getByRole('button', {
        name: 'V7/V (usual next)',
      }),
    );
    await user.click(triads().getByRole('button', { name: 'V (usual next)' }));
    expect(screen.getByLabelText('Progression')).toHaveValue('ii V7/V V');
    await user.click(screen.getByRole('button', { name: 'Remove V7/V (chord 2)' }));
    expect(chordNames()).toEqual(['ii', 'V']);
    await user.click(screen.getByRole('button', { name: 'Remove last' }));
    expect(screen.getByLabelText('Progression')).toHaveValue('ii');
    disconnect();
  });

  it('adds a played chord by its numeral, and follows the key', async () => {
    const user = userEvent.setup();
    const { disconnect, chordNames, hold, release } = await openBuilder();
    await user.selectOptions(screen.getByLabelText('Key'), 'C-major');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    hold(62, 66, 69, 72); // D F♯ A C
    release(62, 66, 69, 72);
    await user.click(screen.getByRole('button', { name: 'Add V7/V' }));
    expect(chordNames()).toEqual(['V7/V']);

    await user.click(screen.getByLabelText('Add each chord as I let go'));
    hold(67, 71, 74);
    release(74);
    release(67, 71);
    expect(chordNames()).toEqual(['V7/V', 'V']);
    hold(65, 68, 73); // F A♭ D♭: the Neapolitan in first inversion
    release(65, 68, 73);
    expect(chordNames()).toEqual(['V7/V', 'V', 'N6']);
    hold(66, 70, 73); // F♯ A♯ C♯: nothing in C major
    release(66, 70, 73);
    expect(screen.getByText(/has no Roman numeral in C major/)).toBeInTheDocument();
    expect(chordNames()).toEqual(['V7/V', 'V', 'N6']);

    await user.selectOptions(screen.getByLabelText('Key'), 'G-major');
    expect(screen.getByRole('button', { name: 'Play V7/V' })).toHaveTextContent('A7');
    disconnect();
  });

  it('changes key on the way: a pivot, the palette in the new key, and removing keeps the labels (M6c)', async () => {
    const user = userEvent.setup();
    const { disconnect, chordNames } = await openBuilder();
    await user.selectOptions(screen.getByLabelText('Key'), 'C-major');
    const input = screen.getByLabelText('Progression');
    await user.clear(input);
    await user.type(input, 'C: I G: vi=ii V7 I');
    expect(chordNames()).toEqual(['I', 'ii', 'V7', 'I']);
    expect(screen.getByRole('button', { name: 'Play ii' })).toHaveTextContent(
      'pivot: vi in C major = ii in G major',
    );
    // I → vi (the pivot's reading in C) follows the flowchart.
    expect(screen.getByTestId('flow')).toHaveTextContent('Every step follows');
    expect(
      screen.getByRole('button', { name: 'Save as MIDI: C: I G: vi=ii V7 I (C major to G major)' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add a chord in G major' })).toBeInTheDocument();
    // The palette is G major's now: its V is D.
    await user.click(
      within(screen.getByRole('group', { name: 'Triads' })).getByRole('button', { name: 'V' }),
    );
    expect(screen.getByRole('button', { name: 'Play V' })).toHaveTextContent('D');
    await user.click(screen.getByRole('button', { name: 'Remove V7 (chord 3)' }));
    expect(input).toHaveValue('C: I G: vi=ii I V');
    disconnect();
  });

  it('starts with a progression sent in the address (from the pivot-chord finder)', () => {
    const services = testServices('none');
    renderApp(
      `/sandbox?tab=progression&text=${encodeURIComponent('C: I a: ii=iv V7 i')}`,
      services,
    );
    expect(screen.getByLabelText('Progression')).toHaveValue('C: I a: ii=iv V7 i');
  });
});
