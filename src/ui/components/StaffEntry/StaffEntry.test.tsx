import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { formatPitch, type Pitch } from '../../../engine/pitch';
import { key } from '../../../engine/key';
import { testServices } from '../../../test/renderApp';
import { StaffEntry } from './StaffEntry';

function setup(props: Partial<Parameters<typeof StaffEntry>[0]> = {}) {
  const services = testServices('none');
  const onChange = vi.fn<(columns: Pitch[][]) => void>();
  const utils = render(
    <ServicesProvider services={services}>
      <StaffEntry clef="treble" label="Answer" onChange={onChange} {...props} />
      <div data-keyboard-dock="" tabIndex={-1}>
        dock
      </div>
    </ServicesProvider>,
  );
  const entry = screen.getByRole('group', { name: 'Answer' });
  const last = () =>
    (onChange.mock.calls.at(-1)?.[0] ?? []).map((c) => c.map(formatPitch).join(' '));
  return { ...utils, services, entry, onChange, last };
}

/**
 * Wait for the (fake) staff to draw, and return what a click on it hits: the drawing's container, since
 * VexFlow's svg has pointer-events: none.
 */
async function drawn(entry: HTMLElement) {
  await waitFor(() => {
    expect(entry.querySelector('svg')).not.toBeNull();
  });
  return (entry.querySelector('svg') as SVGSVGElement).parentElement as HTMLElement;
}

describe('StaffEntry', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly cb: ResizeObserverCallback;
        constructor(cb: ResizeObserverCallback) {
          this.cb = cb;
        }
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

  it('places a note where the staff is clicked, with the key signature', async () => {
    const { entry, last } = setup({ keySignature: key('F', 'major') });
    const svg = await drawn(entry);
    // Fake layout: treble middle line (B4) at y = 50, first column at x = 100.
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 50 });
    expect(last()).toEqual(['B♭4']);
    // Clicking it again (it's selected) removes it.
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 50 });
    expect(last()).toEqual([]);
  });

  it('waits for a touch to be a click, since it may be scrolling', async () => {
    const { entry, last, onChange } = setup();
    const svg = await drawn(entry);
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 50, pointerType: 'touch' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(svg, { clientX: 100, clientY: 50 });
    expect(last()).toEqual(['B4']);
    // With a mouse the press counts (here it takes the note away), and the click after it doesn't again.
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 50, pointerType: 'mouse' });
    fireEvent.click(svg, { clientX: 100, clientY: 50 });
    expect(last()).toEqual([]);
  });

  it('enters notes on the bass staff of a grand staff', async () => {
    const { entry, last } = setup({ clef: 'grand' });
    const svg = await drawn(entry);
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 145 });
    expect(last()).toEqual(['C3']);
  });

  it('ignores clicks outside the drawing and keys it does not use', async () => {
    const { entry, onChange } = setup();
    await drawn(entry);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.keyDown(entry, { key: 'Tab' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('writes played chords while focused or while the piano dock has focus', () => {
    const { entry, services, last } = setup();
    const play = (...midis: number[]) => {
      act(() => {
        for (const m of midis) services.midi.press(m, 'onscreen');
        for (const m of midis) services.midi.release(m, 'onscreen');
      });
    };
    play(60);
    expect(last()).toEqual([]);
    act(() => {
      entry.focus();
    });
    play(60, 64, 67);
    expect(last()).toEqual(['C4 E4 G4']);
    act(() => {
      screen.getByText('dock').focus();
    });
    play(62);
    expect(last()).toEqual(['C4 E4 G4', 'D4']);
    expect(screen.getByText(/Click here or press Tab/)).toBeInTheDocument();
  });

  it('offers spelling buttons for the selected note (two-step input)', () => {
    const { entry, services, last } = setup();
    act(() => {
      entry.focus();
      services.midi.press(68, 'onscreen');
      services.midi.release(68, 'onscreen');
    });
    expect(last()).toEqual(['A♭4']);
    expect(screen.getByRole('group', { name: 'Spell A♭4 as' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A♭4' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'G♯4' }));
    expect(last()).toEqual(['G♯4']);
    expect(screen.getByRole('group', { name: 'Spell G♯4 as' })).toBeInTheDocument();
  });

  it('shows hints for the selected note and supports undo/clear buttons', () => {
    const { entry, last } = setup();
    act(() => {
      entry.focus();
    });
    fireEvent.keyDown(entry, { key: 'f' });
    expect(screen.getByText(/A note is selected/)).toBeInTheDocument();
    fireEvent.keyDown(entry, { key: '#' });
    expect(last()).toEqual(['F♯4']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(last()).toEqual(['F4']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(last()).toEqual([]);
  });
});
