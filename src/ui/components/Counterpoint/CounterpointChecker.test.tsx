import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { parsePitch } from '../../../engine/pitch';
import { testServices } from '../../../test/renderApp';
import { CounterpointChecker } from './CounterpointChecker';

const line = (text: string) => text.split(' ').map(parsePitch);

describe('CounterpointChecker', () => {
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

  it('checks a counterpoint, lists what it breaks in words and describes both parts', async () => {
    // Fux's D dorian c.f.; B4 over E4 then A4 over D4 are parallel 5ths.
    render(
      <ServicesProvider services={testServices('none')}>
        <CounterpointChecker initial={line('D4 A4 B4 A4 B4 A4 C5 D5 A4 C♯5 D5')} />
      </ServicesProvider>,
    );
    expect(screen.getByText(/1 error/)).toBeInTheDocument();
    expect(screen.getByText(/parallel 5ths/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole('img', { name: /Counterpoint \(treble clef\): D4.*, A4.*, B4 \(wrong\)/ }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('img', { name: /Cantus firmus \(treble clef\): D4, F4, E4/ }),
    ).toBeInTheDocument();
  });

  it('writes as notes are played, and shows a correct solution', async () => {
    const services = testServices('none');
    render(
      <ServicesProvider services={services}>
        <CounterpointChecker choose />
      </ServicesProvider>,
    );
    expect(screen.getByText('Write a counterpoint to check it.')).toBeInTheDocument();
    act(() => {
      screen.getByRole('group', { name: 'Counterpoint' }).focus();
      for (const m of [62, 69]) {
        services.midi.press(m, 'onscreen');
        services.midi.release(m, 'onscreen');
      }
    });
    expect(screen.getByText('No errors or warnings so far (2 of 11 notes).')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show a solution' }));
    expect(screen.getByText('No errors or warnings: a correct counterpoint.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: '4' } });
    expect(screen.getByLabelText('Write it')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Show a solution' }));
    await waitFor(() => {
      expect(screen.getByRole('img', { name: /half rest, .* tied to/ })).toBeInTheDocument();
    });
  });
});
