import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { formatPitch } from '../../../engine/pitch';
import { testServices } from '../../../test/renderApp';
import type { Slots } from './satbModel';
import { SatbEntry } from './SatbEntry';

function setup(props: Partial<Parameters<typeof SatbEntry>[0]> = {}) {
  const services = testServices('none');
  const onChange = vi.fn<(columns: Slots[]) => void>();
  const utils = render(
    <ServicesProvider services={services}>
      <SatbEntry label="Four parts" onChange={onChange} {...props} />
    </ServicesProvider>,
  );
  const entry = screen.getByRole('group', { name: 'Four parts' });
  const last = () =>
    (onChange.mock.calls.at(-1)?.[0] ?? []).map((c) =>
      c.map((p) => (p ? formatPitch(p) : '-')).join(' '),
    );
  const play = (...midis: number[]) => {
    act(() => {
      for (const m of midis) services.midi.press(m, 'onscreen');
      for (const m of midis) services.midi.release(m, 'onscreen');
    });
  };
  return { ...utils, entry, last, play };
}

describe('SatbEntry', () => {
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

  it('takes a played chord as four voices, and describes them by voice', async () => {
    const { entry, last, play } = setup();
    act(() => {
      entry.focus();
    });
    play(48, 55, 64, 72);
    expect(last()).toEqual(['C3 G3 E4 C5']);
    await waitFor(() => {
      expect(
        screen.getByRole('img', { name: /soprano C5, alto E4, tenor G3, bass C3/ }),
      ).toBeInTheDocument();
    });
  });

  it('selects a voice with 1–4 and moves the note with Shift', () => {
    const { entry, last, play } = setup();
    act(() => {
      entry.focus();
    });
    play(48, 55, 64, 72);
    fireEvent.keyDown(entry, { key: '3', code: 'Digit3' });
    expect(screen.getByText(/The tenor's G3 is selected/)).toBeInTheDocument();
    fireEvent.keyDown(entry, { key: '#', code: 'Digit2', shiftKey: true });
    expect(last()).toEqual(['C3 E4 G3 C5']);
    fireEvent.click(screen.getByRole('button', { name: 'tenor (Shift+3)' }));
    expect(last()).toEqual(['C3 G3 E4 C5']);
  });

  it('shows the numerals under the columns for screen readers too', () => {
    setup({ under: ['I', 'V'] });
    expect(screen.getByText('Numerals: I, V.')).toBeInTheDocument();
  });
});
