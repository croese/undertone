import { fireEvent, render, screen } from '@testing-library/react';
import { pianoLayout } from './layout';
import { PianoKeyboard } from './PianoKeyboard';

const key = (container: HTMLElement, midi: number) => {
  const el = container.querySelector<HTMLElement>(`[data-midi="${midi}"]`);
  if (!el) throw new Error(`no key ${midi}`);
  return el;
};

describe('pianoLayout', () => {
  it('lays out one octave: 7 white keys and 5 black keys between them', () => {
    const { whites, blacks } = pianoLayout(60, 71);
    expect(whites.map((w) => w.midi)).toEqual([60, 62, 64, 65, 67, 69, 71]);
    expect(blacks).toEqual([
      { midi: 61, center: 1 },
      { midi: 63, center: 2 },
      { midi: 66, center: 4 },
      { midi: 68, center: 5 },
      { midi: 70, center: 6 },
    ]);
  });

  it('covers the full piano with 52 white keys', () => {
    expect(pianoLayout(21, 108).whites).toHaveLength(52);
  });
});

describe('PianoKeyboard', () => {
  it('renders labelled C keys and an accessible group', () => {
    render(<PianoKeyboard low={48} high={72} />);
    expect(screen.getByRole('group', { name: /C3 to C5/ })).toBeInTheDocument();
    expect(screen.getByText('C4')).toBeInTheDocument();
  });

  it('shows held, sounding and latched states', () => {
    const { container } = render(
      <PianoKeyboard low={60} high={72} held={[60]} sounding={[60, 64]} latched={[67]} />,
    );
    expect(key(container, 60).dataset.state).toBe('held');
    expect(key(container, 64).dataset.state).toBe('sounding');
    expect(key(container, 67).dataset.state).toBe('latched');
    expect(key(container, 62).dataset.state).toBe('idle');
  });

  it('reports pointer presses, glides and releases', () => {
    const onPress = vi.fn();
    const onRelease = vi.fn();
    const { container } = render(
      <PianoKeyboard low={60} high={72} onPress={onPress} onRelease={onRelease} />,
    );
    fireEvent.pointerDown(key(container, 60), { pointerId: 1, button: 0 });
    expect(onPress).toHaveBeenLastCalledWith(60);
    fireEvent.pointerOver(key(container, 61), { pointerId: 1 });
    expect(onRelease).toHaveBeenLastCalledWith(60);
    expect(onPress).toHaveBeenLastCalledWith(61);
    fireEvent.pointerUp(key(container, 61), { pointerId: 1 });
    expect(onRelease).toHaveBeenLastCalledWith(61);
    // A hover with no button down does nothing.
    fireEvent.pointerOver(key(container, 62), { pointerId: 2 });
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('supports several pointers at once (multi-touch chords)', () => {
    const onPress = vi.fn();
    const onRelease = vi.fn();
    const { container } = render(
      <PianoKeyboard low={60} high={72} onPress={onPress} onRelease={onRelease} />,
    );
    fireEvent.pointerDown(key(container, 60), { pointerId: 1, button: 0 });
    fireEvent.pointerDown(key(container, 64), { pointerId: 2, button: 0 });
    fireEvent.pointerCancel(key(container, 60), { pointerId: 1 });
    expect(onPress.mock.calls).toEqual([[60], [64]]);
    expect(onRelease.mock.calls).toEqual([[60]]);
  });

  it('toggles instead of pressing in latch mode, and ignores right-clicks', () => {
    const onPress = vi.fn();
    const onToggle = vi.fn();
    const { container } = render(
      <PianoKeyboard low={60} high={72} latch onPress={onPress} onToggle={onToggle} />,
    );
    fireEvent.pointerDown(key(container, 64), { pointerId: 1, button: 0 });
    fireEvent.pointerDown(key(container, 65), { pointerId: 1, button: 2 });
    expect(onToggle.mock.calls).toEqual([[64]]);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('prints computer-keyboard labels', () => {
    render(<PianoKeyboard low={60} high={72} keyLabel={(m) => (m === 60 ? 'A' : null)} />);
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('scrolls a range into view when it changes, centred', () => {
    // jsdom has no layout: give each key 10 px per semitone and the scroller a 200 px view.
    const proto = HTMLElement.prototype;
    const left = vi.spyOn(proto, 'offsetLeft', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return Number(this.dataset.midi ?? 0) * 10;
    });
    const width = vi.spyOn(proto, 'offsetWidth', 'get').mockReturnValue(10);
    const client = vi.spyOn(proto, 'clientWidth', 'get').mockReturnValue(200);
    const scrollTo = vi.fn();
    proto.scrollTo = scrollTo;
    const { rerender } = render(<PianoKeyboard low={21} high={108} />);
    rerender(<PianoKeyboard low={21} high={108} showRange={[36, 48]} />);
    // C2–C3 spans 360–490 px: centre it in the 200 px view.
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 325, behavior: 'smooth' });
    scrollTo.mockClear();
    rerender(<PianoKeyboard low={21} high={108} showRange={null} />);
    expect(scrollTo).not.toHaveBeenCalled();
    left.mockRestore();
    width.mockRestore();
    client.mockRestore();
  });
});
