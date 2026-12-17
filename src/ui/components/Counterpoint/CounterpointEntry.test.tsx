import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import type { CpExercise, CpLine } from '../../../engine/counterpoint';
import { formatPitch, parsePitch, parsePitchName } from '../../../engine/pitch';
import { testServices } from '../../../test/renderApp';
import { CounterpointEntry } from './CounterpointEntry';

const exercise: CpExercise = {
  cf: 'C4 D4 C4'.split(' ').map(parsePitch),
  mode: { final: parsePitchName('C'), mode: 'major' },
  species: 2,
  cfAbove: false,
};

describe('CounterpointEntry', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly cb: ResizeObserverCallback;
        constructor(cb: ResizeObserverCallback) {
          this.cb = cb;
        }
        observe(el: Element) {
          Object.defineProperty(el, 'clientWidth', { value: 600, configurable: true });
          this.cb([], this as unknown as ResizeObserver);
        }
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('takes letters and clicks into the slots of the species rhythm', async () => {
    const onChange = vi.fn<(line: CpLine) => void>();
    render(
      <ServicesProvider services={testServices('none')}>
        <CounterpointEntry exercise={exercise} label="Your counterpoint" onChange={onChange} />
      </ServicesProvider>,
    );
    const entry = screen.getByRole('group', { name: 'Your counterpoint' });
    expect(screen.getByText('0 of 5 notes written.')).toBeInTheDocument();
    entry.focus();
    fireEvent.keyDown(entry, { key: 'c' });
    fireEvent.keyDown(entry, { key: 'b' });
    const last = () =>
      (onChange.mock.calls.at(-1)?.[0] ?? []).map((p) => (p ? formatPitch(p) : '-'));
    expect(last()).toEqual(['C5', 'B4', '-', '-', '-']);
    await waitFor(() => {
      expect(
        screen.getByRole('img', {
          name: /C5 half, B4 half \(selected\), 3 blanks|the next note goes here/,
        }),
      ).toBeInTheDocument();
    });
    // Fake layout: the counterpoint's staff (the upper one) has its middle line (B4) at y = 60, 10 px between
    // lines; slot 3 is at x = 190. A click at y = 45 is E5.
    fireEvent.pointerDown(entry.querySelector('figure div') as Element, {
      clientX: 190,
      clientY: 45,
    });
    expect(last()).toEqual(['C5', 'B4', '-', 'E5', '-']);
    expect(screen.getByText('3 of 5 notes written.')).toBeInTheDocument();
  });
});
