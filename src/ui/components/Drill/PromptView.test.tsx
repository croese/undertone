import { fireEvent, render, screen } from '@testing-library/react';
import { PromptView } from './PromptView';
import { promptSound } from './useDrillSession';

describe('PromptView', () => {
  it('offers the question without its cadence when there is one', () => {
    const onPlay = vi.fn();
    render(
      <PromptView prompt={{ text: 'Q', audio: [[60]], context: [[48], [53]] }} onPlay={onPlay} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play the sound again' }));
    fireEvent.click(screen.getByRole('button', { name: '▶ Without the cadence' }));
    expect(onPlay.mock.calls).toEqual([[true], [false]]);
  });

  it('only replays the cadence when the question is to find a note', () => {
    render(<PromptView prompt={{ text: 'Q', audio: [], context: [[48]] }} onPlay={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Play the cadence again' })).toHaveTextContent(
      'Hear the cadence again',
    );
    expect(screen.queryByText(/Without the cadence/)).not.toBeInTheDocument();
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
