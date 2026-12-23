import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { attachQwertyPiano } from '../../../io/midi/qwertyAdapter';
import type { MidiService } from '../../../io/midi/MidiService';
import type { CheckResult } from '../../../exercises/framework/types';
import { summary } from '../../../test/srsFixtures';
import { testServices } from '../../../test/renderApp';
import completeJson from '../../../content/drills/rhythm-complete.json';
import dictationJson from '../../../content/drills/melodic-dictation.json';
import { intervalInversionGenerator } from '../../../exercises/generators/intervalInversion';
import { intervalSizeGenerator } from '../../../exercises/generators/intervalSize';
import { melodicDictationGenerator } from '../../../exercises/generators/melodicDictation';
import { rhythmWriteGenerator } from '../../../exercises/generators/rhythmWrite';
import { createRng } from '../../../exercises/framework/rng';
import { key } from '../../../engine/key';
import { formatPitch, parsePitch, type Pitch, staffStep } from '../../../engine/pitch';
import { formatRhythm, parseRhythm, parseTimeSignature } from '../../../engine/rhythm';
import { BassNumeralsAnswer } from './BassNumeralsAnswer';
import { ChoiceAnswer } from './ChoiceAnswer';
import { FeedbackPanel } from './FeedbackPanel';
import { KeySignatureAnswer } from './KeySignatureAnswer';
import { MelodyAnswer } from './MelodyAnswer';
import { NumbersAnswer } from './NumbersAnswer';
import { RhythmAnswer } from './RhythmAnswer';
import { SatbAnswer } from './SatbAnswer';
import { SessionSummary } from './SessionSummary';
import { StaffAnswer } from './StaffAnswer';
import { StepsAnswer } from './StepsAnswer';

function withServices(ui: ReactNode) {
  const services = testServices('none');
  render(<ServicesProvider services={services}>{ui}</ServicesProvider>);
  return services;
}

function tap(midi: MidiService, ...notes: number[]) {
  act(() => {
    for (const n of notes) midi.press(n, 'onscreen');
    for (const n of notes) midi.release(n, 'onscreen');
  });
}

describe('ChoiceAnswer', () => {
  const options = ['C', 'D', 'E'].map((l) => ({ id: l, label: l, key: l.toLowerCase() }));

  it('picks an option by its letter key without playing the computer-keyboard piano', () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <ChoiceAnswer options={options} disabled={false} onAnswer={onAnswer} />,
    );
    const played = vi.fn();
    midi.subscribe(played);
    const detach = attachQwertyPiano(window, midi, {
      isEnabled: () => true,
      getBase: () => 60,
      setBase: () => undefined,
    });
    // "d" is also a piano key (KeyD) on the computer keyboard.
    fireEvent.keyDown(document.body, { key: 'd', code: 'KeyD' });
    expect(onAnswer).toHaveBeenCalledWith('D');
    expect(played).not.toHaveBeenCalled();
    // Number keys still work, and the buttons show the letter.
    fireEvent.keyDown(document.body, { key: '3', code: 'Digit3' });
    expect(onAnswer).toHaveBeenLastCalledWith('E');
    expect(screen.getByRole('button', { name: 'C' })).toHaveTextContent(/^C$/);
    detach();
  });

  it('picks a size by its number, waiting for the second digit of 10 to 13', () => {
    const onAnswer = vi.fn();
    const q = intervalSizeGenerator.generate(
      createRng(1),
      intervalSizeGenerator.parse({ sizes: [8, 9, 10, 11, 12, 13] }),
      'read',
    );
    if (q.input.kind !== 'choice') throw new Error('expected choices');
    withServices(<ChoiceAnswer options={q.input.options} disabled={false} onAnswer={onAnswer} />);
    const type = (...keys: string[]) => {
      onAnswer.mockClear();
      for (const k of keys) fireEvent.keyDown(document.body, { key: k });
      return onAnswer.mock.calls.map(([id]) => String(id));
    };
    expect(screen.getByRole('button', { name: '10th' })).toHaveTextContent('1010th');
    expect(type('1')).toEqual([]);
    expect(type('0')).toEqual(['10']);
    expect(type('1', '3')).toEqual(['13']);
    expect(type('1', '1')).toEqual(['11']);
    expect(type('8')).toEqual(['8']);
    expect(type('1', '9')).toEqual(['9']);
    // Not the 3rd button, and any other key forgets the 1.
    expect(type('3')).toEqual([]);
    expect(type('1', 'x', '0')).toEqual([]);
  });
});

describe('StaffAnswer', () => {
  it('takes a played note in the spelling the prompt names, but not a typed one', () => {
    const onAnswer = vi.fn();
    // Invert D♯4–F♯4 around F♯4: D♯5. The keyboard's own guess would be E♭5.
    const q = Array.from({ length: 2000 }, (_, seed) =>
      intervalInversionGenerator.generate(
        createRng(seed),
        intervalInversionGenerator.parse({ intervals: ['m3'] }),
        'write',
      ),
    ).find((x) => x.id === 'D♯4-F♯4-treble-write-high');
    if (q?.input.kind !== 'staff') throw new Error('no such question');
    const { midi } = withServices(
      <StaffAnswer spec={q.input} disabled={false} onAnswer={onAnswer} />,
    );
    const staff = screen.getByRole('group', { name: 'Your answer' });
    const last = () => {
      fireEvent.keyDown(staff, { key: 'Enter' });
      const columns = onAnswer.mock.lastCall?.[0] as Pitch[][];
      return {
        written: columns.flat().map(formatPitch),
        correct: intervalInversionGenerator.check(q, { kind: 'staff', columns }).correct,
      };
    };
    act(() => {
      staff.focus();
    });
    tap(midi, 75);
    expect(last()).toEqual({ written: ['F♯4', 'D♯5'], correct: true });
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.keyDown(staff, { key: 'e' });
    fireEvent.keyDown(staff, { key: 'ArrowUp', shiftKey: true });
    fireEvent.keyDown(staff, { key: '-' });
    const typed = last();
    expect(typed.written[1]).toMatch(/^E♭/);
    expect(typed.correct).toBe(false);
  });
});

describe('BassNumeralsAnswer', () => {
  const setup = () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <BassNumeralsAnswer
        spec={{
          kind: 'bassNumerals',
          keySignature: key('C', 'major'),
          length: 4,
          given: { bass: parsePitch('C3'), numeral: 'I' },
          options: ['I', 'IV', 'V'].map((id) => ({ id, label: id })),
        }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const type = (k: string) =>
      fireEvent.keyDown(document.activeElement ?? document.body, { key: k });
    return { onAnswer, midi, type, staff: screen.getByRole('group', { name: 'Your bass line' }) };
  };
  const slot = (name: string) => screen.getByRole('button', { name });

  it('takes notes and numerals in any order, from the keys alone', () => {
    const { onAnswer, type, staff } = setup();
    expect(slot('Chord 1: I (given)')).toBeDisabled();
    staff.focus();
    type('f');
    type('2');
    type('3');
    type('g');
    type('c');
    type('1');
    expect(slot('Chord 2: IV')).toBeInTheDocument();
    expect(slot('Chord 4: I')).toBeInTheDocument();
    type('Enter');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(
      ['C3', 'F3', 'G3', 'C4'].map((p) => parsePitch(p)),
      ['I', 'IV', 'V', 'I'],
    );
  });

  it('a numeral goes to the chosen chord, then on to the next one without', () => {
    const { onAnswer } = setup();
    const choose = (name: string) => {
      fireEvent.click(screen.getByRole('button', { name }));
    };
    choose('Chord 4: no numeral yet');
    choose('I');
    // Round to chord 2.
    expect(slot('Chord 2: no numeral yet')).toHaveAttribute('aria-pressed', 'true');
    choose('IV');
    choose('V');
    // All filled: it stays, so a second choice replaces the last.
    choose('IV');
    expect(slot('Chord 3: IV')).toHaveAttribute('aria-pressed', 'true');
    choose('Chord 2: IV');
    choose('V');
    fireEvent.click(screen.getByRole('button', { name: /^Check/ }));
    expect(onAnswer).toHaveBeenCalledWith([parsePitch('C3')], ['I', 'V', 'IV', 'I']);
  });

  it('keeps the given note: Clear goes back to it, and it can’t be selected or changed', () => {
    const { onAnswer, type, staff } = setup();
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect(clear).toBeDisabled();
    staff.focus();
    // Trying to change the given note.
    for (const k of ['ArrowLeft', 'ArrowUp', '#', 'r', 'Backspace']) type(k);
    type('a');
    type('b');
    fireEvent.click(clear);
    expect(clear).toBeDisabled();
    staff.focus();
    for (const k of ['f', 'g', 'c', '2', '3', '1', 'Enter']) type(k);
    expect(onAnswer).toHaveBeenCalledWith(
      ['C3', 'F3', 'G3', 'C4'].map((p) => parsePitch(p)),
      ['I', 'IV', 'V', 'I'],
    );
  });

  it('takes the bass line from a MIDI keyboard, also after choosing a numeral with the mouse', () => {
    const { onAnswer, midi, staff, type } = setup();
    staff.focus();
    tap(midi, 41);
    const numeral = screen.getByRole('button', { name: 'IV' });
    // The press doesn't take the focus from the staff.
    expect(fireEvent.mouseDown(numeral)).toBe(false);
    fireEvent.click(numeral);
    tap(midi, 43);
    type('Enter');
    expect(onAnswer).toHaveBeenCalledWith(
      ['C3', 'F2', 'G2'].map((p) => parsePitch(p)),
      ['I', 'IV', null, null],
    );
  });
});

describe('NumbersAnswer', () => {
  it('takes numbers by button or key, without playing the computer-keyboard piano', () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <NumbersAnswer
        spec={{ kind: 'numbers', format: 'prime' }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const played = vi.fn();
    midi.subscribe(played);
    const detach = attachQwertyPiano(window, midi, {
      isEnabled: () => true,
      getBase: () => 60,
      setBase: () => undefined,
    });
    const type = (k: string, code: string) => fireEvent.keyDown(document.body, { key: k, code });
    const row = screen.getByTestId('numbers-row');
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    type('Enter', 'Enter');
    expect(onAnswer).not.toHaveBeenCalled();
    type('0', 'Digit0');
    fireEvent.click(screen.getByRole('button', { name: /^4/ }));
    type('e', 'KeyE');
    expect(row).toHaveTextContent('(04E_)');
    type('Backspace', 'Backspace');
    type('t', 'KeyT');
    expect(row).toHaveTextContent('(04T_)');
    expect(played).not.toHaveBeenCalled();
    type('Enter', 'Enter');
    expect(onAnswer).toHaveBeenCalledWith([0, 4, 10]);
    detach();
  });

  it('stops at a vector’s six digits, and needs all of them', () => {
    const onAnswer = vi.fn();
    withServices(
      <NumbersAnswer
        spec={{ kind: 'numbers', format: 'vector', length: 6 }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const check = screen.getByRole('button', { name: 'Check' });
    for (const k of '00111') fireEvent.keyDown(document.body, { key: k });
    expect(screen.getByTestId('numbers-row')).toHaveTextContent('00111_');
    expect(check).toBeDisabled();
    for (const k of 'e09') fireEvent.keyDown(document.body, { key: k });
    fireEvent.click(check);
    expect(onAnswer).toHaveBeenCalledWith([0, 0, 1, 1, 1, 0]);
  });
});

describe('StepsAnswer', () => {
  it('counts each key press as a step for single notes, so legato works', () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <StepsAnswer steps={3} notesPerStep={1} disabled={false} onAnswer={onAnswer} />,
    );
    expect(screen.getByText(/Play the 3 notes/)).toBeInTheDocument();
    act(() => {
      midi.press(60, 'onscreen');
      midi.press(62, 'onscreen'); // still holding C
    });
    expect(screen.getByText('Heard: C4 · D4 (2 of 3)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    act(() => {
      midi.release(60, 'onscreen');
      midi.release(62, 'onscreen');
    });
    tap(midi, 64);
    tap(midi, 65);
    expect(onAnswer).not.toHaveBeenCalled();
    tap(midi, 67);
    expect(onAnswer).toHaveBeenCalledWith([[64], [65], [67]]);
  });

  it('takes each captured chord as a step for chords', () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <StepsAnswer steps={2} notesPerStep={3} disabled={false} onAnswer={onAnswer} />,
    );
    expect(screen.getByText(/Play the 2 chords/)).toBeInTheDocument();
    tap(midi, 67, 60, 64);
    expect(screen.getByText('Heard: C4+E4+G4 (1 of 2)')).toBeInTheDocument();
    tap(midi, 62, 65, 69);
    expect(onAnswer).toHaveBeenCalledWith([
      [60, 64, 67],
      [62, 65, 69],
    ]);
  });

  it('ignores notes once answered', () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <StepsAnswer steps={1} notesPerStep={1} disabled={true} onAnswer={onAnswer} />,
    );
    expect(screen.getByText(/Play the 1 note /)).toBeInTheDocument();
    tap(midi, 60);
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe('KeySignatureAnswer', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly cb: ResizeObserverCallback) {}
        observe(el: Element) {
          Object.defineProperty(el, 'clientWidth', { value: 400, configurable: true });
          this.cb([], this as unknown as ResizeObserver);
        }
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('places accidentals by typing or clicking, then checks with Enter', async () => {
    const onAnswer = vi.fn();
    withServices(
      <KeySignatureAnswer
        spec={{ kind: 'keySignature', clef: 'treble', maxAccidentals: 7 }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const entry = screen.getByRole('group', { name: 'Your key signature' });
    await waitFor(() => {
      expect(entry.querySelector('svg[data-overlay]')).not.toBeNull();
    });
    fireEvent.keyDown(entry, { key: 'b' });
    fireEvent.keyDown(entry, { key: 'b' });
    expect(entry.querySelectorAll('svg[data-overlay] text')).toHaveLength(1);
    expect(screen.getByText(/Placing/)).toHaveTextContent('Placing flats (1 of up to 7)');
    // Fake layout: middle line at y = 50, 10 px between lines; a click at 35 is the 3rd space.
    fireEvent.pointerDown(entry.querySelector('figure div') as Element, {
      clientX: 100,
      clientY: 35,
    });
    expect(screen.getByRole('img', { name: /Your key signature: B♭ E♭/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '♯ Sharps' }));
    fireEvent.keyDown(entry, { key: 'f' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove last' }));
    fireEvent.keyDown(entry, { key: 'Enter' });
    expect(onAnswer).toHaveBeenCalledWith([
      { position: 0, accidental: -1 },
      { position: 3, accidental: -1 },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByRole('button', { name: /Check/ }));
    expect(onAnswer).toHaveBeenLastCalledWith([]);
  });
});

describe('MelodyAnswer', () => {
  it('writes notes with their rhythm after the given first note, then checks with Enter', () => {
    const onAnswer = vi.fn();
    withServices(
      <MelodyAnswer
        spec={{
          kind: 'melody',
          clef: 'treble',
          keySignature: key('G', 'major'),
          timeSignature: parseTimeSignature('3/4'),
          bars: 1,
          given: [parsePitch('B4')],
          givenRhythm: parseRhythm('q'),
        }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const entry = screen.getByRole('group', { name: 'Your melody' });
    fireEvent.focus(entry);
    // A, then G, made a half note (number key 6 picks the half note for the selected note), in G major.
    fireEvent.keyDown(entry, { key: 'a' });
    fireEvent.keyDown(entry, { key: 'g' });
    fireEvent.keyDown(entry, { key: '6' });
    fireEvent.keyDown(entry, { key: 'Enter' });
    const [columns, events] = onAnswer.mock.calls[0] as [unknown[][], never];
    expect(columns.map((c) => c[0])).toEqual([
      parsePitch('B4'),
      parsePitch('A4'),
      parsePitch('G4'),
    ]);
    expect(formatRhythm(events)).toBe('q q h');
  });
});

describe('SatbAnswer', () => {
  it('starts from the given bass, takes played chords, and checks with Enter', () => {
    const onAnswer = vi.fn();
    const { midi } = withServices(
      <SatbAnswer
        spec={{
          kind: 'satb',
          keySignature: key('C', 'major'),
          given: [
            [parsePitch('C3'), null, null, null],
            [parsePitch('G2'), null, null, null],
          ],
          labels: ['I', 'V'],
        }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const entry = screen.getByRole('group', { name: 'Your four parts' });
    expect(screen.getByText('Numerals: I, V.')).toBeInTheDocument();
    act(() => {
      entry.focus();
    });
    // The upper three voices of the first chord, played one key at a time, fill its column.
    tap(midi, 55);
    tap(midi, 64);
    tap(midi, 72);
    fireEvent.keyDown(entry, { key: 'Enter' });
    const [columns] = onAnswer.mock.calls[0] as [
      ((typeof parsePitch extends (s: string) => infer P ? P : never) | null)[][],
    ];
    expect(columns[0]).toEqual(['C3', 'G3', 'E4', 'C5'].map(parsePitch));
    expect(columns[1]).toEqual([parsePitch('G2'), null, null, null]);

    // Clear keeps the given bass (review of M7a).
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.keyDown(entry, { key: 'Enter' });
    const [cleared] = onAnswer.mock.calls[1] as [unknown[][]];
    expect(cleared).toEqual([
      [parsePitch('C3'), null, null, null],
      [parsePitch('G2'), null, null, null],
    ]);
  });
});

describe('timed feedback and summary', () => {
  const right: CheckResult = {
    correct: true,
    feedback: { message: 'Yes.', answer: { clef: 'treble', columns: [] }, audio: [] },
  };

  it('says a slow right answer counts half, and hides "hear" when there is nothing to play', () => {
    render(
      <FeedbackPanel
        result={right}
        title="Drill"
        slowTargetMs={2500}
        last={false}
        onPlay={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(screen.getByText(/slower than the 2.5 s target, so it counts half/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hear the answer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save as MIDI/ })).not.toBeInTheDocument();
  });

  it('shows the target time and the slow answers in the summary', () => {
    render(
      <SessionSummary
        summary={{ ...summary(), medianMs: 2100, slow: 2, targetMs: 3000 }}
        outcome={null}
      />,
    );
    expect(screen.getByText('Typical answer time: 2.1 s (target 3 s)')).toBeInTheDocument();
    expect(screen.getByText('Right but slow (half credit): 2')).toBeInTheDocument();
  });
});

/** A melodic dictation question whose notes can be typed as letters: no accidentals, no leap past a 4th. */
function dictation(tier: number, rhythmOk: (text: string) => boolean = () => true) {
  const params = melodicDictationGenerator.parse({
    ...dictationJson.params,
    ...dictationJson.tiers[tier]?.params,
    keyModes: ['major'],
  });
  for (let seed = 0; seed < 500; seed++) {
    const q = melodicDictationGenerator.generate(createRng(seed), params, 'hear');
    const { pitches, rhythm } = q.data;
    const near = pitches.every(
      (p, i) => i === 0 || Math.abs(staffStep(p) - staffStep(pitches[i - 1] as Pitch)) <= 3,
    );
    if (near && (!rhythm || rhythmOk(formatRhythm(rhythm)))) return q;
  }
  throw new Error('no such question');
}

describe('melodic dictation: Clear keeps the given first note', () => {
  const clear = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  };

  it('notes only: Clear, then write the rest, and the answer is right', () => {
    const q = dictation(0);
    if (q.input.kind !== 'staff') throw new Error('wrong input');
    const onAnswer = vi.fn();
    withServices(<StaffAnswer spec={q.input} disabled={false} onAnswer={onAnswer} />);
    const entry = screen.getByRole('group', { name: 'Your answer' });
    const type = (k: string) => fireEvent.keyDown(entry, { key: k });
    fireEvent.focus(entry);
    for (const k of ['ArrowLeft', 'ArrowUp', 'Backspace', 'a', 'b']) type(k);
    clear();
    for (const p of q.data.pitches.slice(1)) type(p.letter.toLowerCase());
    type('Enter');
    const [columns] = onAnswer.mock.calls[0] as [Pitch[][]];
    const result = melodicDictationGenerator.check(q, { kind: 'staff', columns });
    expect(result.correct, result.feedback.message).toBe(true);
  });

  it('with rhythm: Clear, then write the rest, and the answer is right', () => {
    const KEYS: Record<string, string> = { h: '6', q: '5', '8': '4' };
    // A first note that isn't a quarter (what new notes start as), to see its own value kept.
    const q = dictation(2, (text) => /^[h8]( [hq8])+$/.test(text));
    if (q.input.kind !== 'melody') throw new Error('wrong input');
    const onAnswer = vi.fn();
    withServices(<MelodyAnswer spec={q.input} disabled={false} onAnswer={onAnswer} />);
    const entry = screen.getByRole('group', { name: 'Your melody' });
    const type = (k: string) => fireEvent.keyDown(entry, { key: k });
    fireEvent.focus(entry);
    // Neither its pitch nor its rhythm changes.
    for (const k of ['ArrowLeft', 'ArrowUp', '.', '0', 't', 'Backspace', 'a', '4', 'b']) type(k);
    clear();
    q.data.pitches.slice(1).forEach((p, i) => {
      type(p.letter.toLowerCase());
      type(KEYS[q.data.rhythm?.[i + 1]?.duration.value ?? ''] as string);
    });
    type('Enter');
    const [columns, events] = onAnswer.mock.calls[0] as [Pitch[][], never];
    expect(formatRhythm(events)).toBe(formatRhythm(q.data.rhythm ?? []));
    const result = melodicDictationGenerator.check(q, { kind: 'melody', columns, events });
    expect(result.correct, result.feedback.message).toBe(true);
  });
});

describe('StaffAnswer: given notes to build on stay editable', () => {
  it('an interval’s given note can be deleted, as a note is added to its column', () => {
    const onAnswer = vi.fn();
    withServices(
      <StaffAnswer
        spec={{
          kind: 'staff',
          clef: 'treble',
          given: [[parsePitch('C4')]],
          maxColumns: 2,
          maxNotesPerColumn: 2,
        }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    const entry = screen.getByRole('group', { name: 'Your answer' });
    fireEvent.focus(entry);
    for (const k of ['e', 'Enter']) fireEvent.keyDown(entry, { key: k });
    expect(onAnswer).toHaveBeenLastCalledWith([[parsePitch('C4'), parsePitch('E4')]]);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.keyDown(entry, { key: 'Enter' });
    expect(onAnswer).toHaveBeenLastCalledWith([]);
  });
});

describe('finish the bar: Clear keeps the given start', () => {
  it('Clear, then write the rest, and the answer is right', () => {
    const params = rhythmWriteGenerator.parse({
      ...completeJson.params,
      ...completeJson.tiers[0]?.params,
    });
    // One beat is missing, so a quarter note finishes any bar.
    const q = rhythmWriteGenerator.generate(createRng(3), params, 'write');
    if (q.input.kind !== 'rhythm') throw new Error('wrong input');
    expect(q.input.given.length).toBeGreaterThan(0);
    const onAnswer = vi.fn();
    withServices(<RhythmAnswer spec={q.input} disabled={false} onAnswer={onAnswer} />);
    const entry = screen.getByRole('group', { name: 'Your rhythm' });
    const type = (k: string) => fireEvent.keyDown(entry, { key: k });
    const clear = screen.getByRole('button', { name: 'Clear' });
    fireEvent.focus(entry);
    expect(clear).toBeDisabled();
    for (const k of ['Backspace', '.', '0', 't', 'ArrowLeft', 'Backspace', '4', '4']) type(k);
    fireEvent.click(clear);
    type('5');
    type('Enter');
    const [events] = onAnswer.mock.calls[0] as [never];
    const result = rhythmWriteGenerator.check(q, { kind: 'rhythm', events });
    expect(result.correct, result.feedback.message).toBe(true);
  });
});
