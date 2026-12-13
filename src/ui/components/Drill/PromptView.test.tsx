import { fireEvent, render, screen } from '@testing-library/react';
import { exportNotes } from './exportNotes';
import { PromptView } from './PromptView';
import { promptSound } from './useDrillSession';

describe('PromptView', () => {
  it('offers the question without its cadence when there is one', () => {
    const onPlay = vi.fn();
    render(
      <PromptView
        prompt={{ text: 'Q', audio: [[60]], context: [[48], [53]] }}
        title="Hearing"
        onPlay={onPlay}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play the sound again' }));
    fireEvent.click(screen.getByRole('button', { name: '▶ Without the cadence' }));
    expect(onPlay.mock.calls).toEqual([[true], [false]]);
  });

  it('only replays the cadence when the question is to find a note', () => {
    render(
      <PromptView prompt={{ text: 'Q', audio: [], context: [[48]] }} title="T" onPlay={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Play the cadence again' })).toHaveTextContent(
      'Hear the cadence again',
    );
    expect(screen.queryByText(/Without the cadence/)).not.toBeInTheDocument();
  });
});

describe('PromptView MIDI export', () => {
  it('saves the question with its cadence, titled by the drill (not the answer)', () => {
    render(
      <PromptView
        prompt={{ text: 'Q', audio: [[60]], context: [[48], [53]] }}
        title="Scale degrees by ear"
        onPlay={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Save as MIDI: Scale degrees by ear: question' }),
    ).toBeInTheDocument();
  });

  it('exports a silent prompt as written, and nothing when there are no notes', () => {
    const staff = {
      clef: 'treble' as const,
      columns: [{ notes: [{ pitch: { letter: 'C' as const, accidental: 0, octave: 4 } }] }],
    };
    const { unmount } = render(
      <PromptView prompt={{ text: 'Name it', staff }} title="Notes" onPlay={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: /Save as MIDI/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Play/ })).not.toBeInTheDocument();
    unmount();
    render(<PromptView prompt={{ text: 'Name it' }} title="Notes" onPlay={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Save as MIDI/ })).not.toBeInTheDocument();
  });
});

describe('exportNotes', () => {
  it('uses the played timing for sounds and one second a column for notation', () => {
    expect(exportNotes([[60, 64]], [[48]], undefined)).toEqual([
      { midi: 48, start: 0, duration: 0.75 },
      { midi: 60, start: 1.25, duration: 1.6 },
      { midi: 64, start: 1.25, duration: 1.6 },
    ]);
    const staff = {
      clef: 'treble' as const,
      columns: [
        { notes: [{ pitch: { letter: 'C' as const, accidental: 0, octave: 4 } }] },
        { notes: [{ pitch: { letter: 'E' as const, accidental: -1, octave: 4 } }] },
      ],
    };
    expect(exportNotes(undefined, undefined, staff)).toEqual([
      { midi: 60, start: 0, duration: 1 },
      { midi: 63, start: 1, duration: 1 },
    ]);
    expect(exportNotes([], undefined, { clef: 'treble', columns: [] })).toBeNull();
  });
});

describe('promptSound', () => {
  it('plays the cadence quickly, rests, then the question at its own pace', () => {
    expect(promptSound([[60, 64]], [[48], [53]])).toEqual({
      steps: [[48], [53], [], [60, 64]],
      lengths: [0.75, 0.75, 0.5, 1.6],
    });
    expect(promptSound([[60], [62]], undefined)).toEqual({
      steps: [[60], [62]],
      lengths: [0.9, 0.9],
    });
    expect(promptSound([], [[48]])).toEqual({ steps: [[48]], lengths: [0.75] });
  });
});
