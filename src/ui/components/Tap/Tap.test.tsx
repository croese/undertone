// M5b: tapping a rhythm (TapAnswer), calibrating tap latency (TapCalibration), the feedback timeline, and
// writing a rhythm (RhythmAnswer).
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { ServicesProvider } from '../../../app/ServicesProvider';
import {
  formatRhythm,
  parseRhythm,
  parseTimeSignature,
  type RhythmEvent,
} from '../../../engine/rhythm';
import { useSettingsStore } from '../../../state/settingsStore';
import { testServices } from '../../../test/renderApp';
import { RhythmAnswer } from '../Drill/RhythmAnswer';
import { TapAnswer } from '../Drill/TapAnswer';
import { TapCalibration } from './TapCalibration';
import { TapTimeline } from './TapTimeline';

/** Render with services whose playTimed "starts" straight away; `origin()` is when its time 0 is heard. */
function setup(ui: ReactNode) {
  const services = testServices('none');
  let origin = 0;
  const playTimed = vi.spyOn(services.audio, 'playTimed').mockImplementation((_n, _c, opts) => {
    origin = performance.now();
    opts?.onStart?.(origin);
    return () => undefined;
  });
  render(
    <MemoryRouter>
      <ServicesProvider services={services}>{ui}</ServicesProvider>
    </MemoryRouter>,
  );
  /** A tap `seconds` after time 0, on a piano key. */
  const tapAt = (seconds: number) => {
    act(() => {
      services.midi.press(60, 'onscreen', 100, origin + seconds * 1000);
      services.midi.release(60, 'onscreen');
    });
  };
  return { services, playTimed, tapAt };
}

const spec = {
  kind: 'taps' as const,
  clicks: [0, 0.5, 1, 1.5].map((at, i) => ({
    at,
    level: i === 0 ? ('bar' as const) : ('beat' as const),
  })),
  countIn: 2,
  length: 2,
  notes: 3,
  beatSeconds: 0.5,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  useSettingsStore.setState({ tapLatencyMs: null });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('TapAnswer', () => {
  it('counts in, collects taps from any key, and answers when the time is up', () => {
    const onAnswer = vi.fn();
    const { playTimed, tapAt } = setup(
      <TapAnswer spec={spec} disabled={false} onAnswer={onAnswer} />,
    );
    expect(screen.getByText(/A bar of clicks counts you in/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start/ }));
    expect(playTimed).toHaveBeenCalledWith([], spec.clicks, expect.anything());
    expect(screen.getByText(/Count-in/)).toBeInTheDocument();
    tapAt(0.5); // along with the count-in: ignored
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(/Tap!/)).toBeInTheDocument();
    tapAt(2);
    tapAt(2.52);
    tapAt(3.5);
    expect(screen.getByText('Tap! 4 taps')).toBeInTheDocument();
    expect(onAnswer).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onAnswer).toHaveBeenCalledOnce();
    const times = onAnswer.mock.calls[0]?.[0] as number[];
    expect(times.map((t) => Math.round(t * 1000) + 0)).toEqual([0, 520, 1500]);
  });

  it('starts on Space, and takes the calibrated latency off every tap', () => {
    useSettingsStore.setState({ tapLatencyMs: 40 });
    const onAnswer = vi.fn();
    const { playTimed, tapAt } = setup(
      <TapAnswer spec={spec} disabled={false} onAnswer={onAnswer} />,
    );
    expect(screen.getByText(/Tap timing calibrated \(40 ms\)/)).toBeInTheDocument();
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(playTimed).toHaveBeenCalledOnce();
    tapAt(2.04);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect((onAnswer.mock.calls[0]?.[0] as number[]).map((t) => Math.round(t * 1000) + 0)).toEqual([
      0,
    ]);
  });

  it('starts over without answering', () => {
    const onAnswer = vi.fn();
    const { tapAt } = setup(<TapAnswer spec={spec} disabled={false} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole('button', { name: /Start/ }));
    tapAt(2);
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Start/ })).toBeInTheDocument();
  });
});

describe('TapCalibration', () => {
  it('measures how late taps land and saves it', () => {
    const { tapAt } = setup(<TapCalibration />);
    expect(screen.getByText(/Not calibrated/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Calibrate' }));
    for (let i = 0; i < 16; i++) tapAt(i * 0.6 + 0.04 + (i % 2) * 0.006);
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(screen.getByRole('status')).toHaveTextContent(/landed 4\d ms after the clicks/);
    fireEvent.click(screen.getByRole('button', { name: /^Use 4\d ms$/ }));
    expect(useSettingsStore.getState().tapLatencyMs).toBeGreaterThanOrEqual(40);
    expect(screen.getByText(/Calibrated: 4\d ms is taken off every tap/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(useSettingsStore.getState().tapLatencyMs).toBeNull();
  });

  it('asks again when too few taps line up', () => {
    const { tapAt } = setup(<TapCalibration />);
    fireEvent.click(screen.getByRole('button', { name: 'Calibrate' }));
    tapAt(3);
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Not enough taps lined up with the clicks \(1 heard\)/,
    );
  });
});

describe('TapTimeline', () => {
  it('sums up hits, misses and extra taps in words', () => {
    render(
      <TapTimeline
        taps={{
          notes: [
            { onset: 0, tap: 0.01 },
            { onset: 0.5, tap: null },
            { onset: 1, tap: 1.02 },
          ],
          extra: [0.7],
          window: 0.0625,
          beatSeconds: 0.5,
          beatsPerBar: 4,
          seconds: 2,
        }}
      />,
    );
    expect(screen.getByText('2 of 3 notes in time, 1 extra tap.')).toBeInTheDocument();
    expect(screen.getByText(/○ a note with no tap/)).toBeInTheDocument();
  });
});

describe('RhythmAnswer', () => {
  it('writes with number keys and the palette, counts the beats and checks on Enter', () => {
    vi.useRealTimers();
    const onAnswer = vi.fn<(events: RhythmEvent[]) => void>();
    setup(
      <RhythmAnswer
        spec={{
          kind: 'rhythm',
          timeSignature: parseTimeSignature('3/4'),
          bars: 1,
          given: parseRhythm('q'),
        }}
        disabled={false}
        onAnswer={onAnswer}
      />,
    );
    expect(screen.getByText('1 of 3 beats written.')).toBeInTheDocument();
    const entry = screen.getByRole('group', { name: 'Your rhythm' });
    entry.focus();
    for (const key of ['4', ' ']) fireEvent.keyDown(entry, { key });
    fireEvent.click(screen.getByRole('button', { name: 'Quarter note (5)' }));
    fireEvent.keyDown(entry, { key: '0' });
    expect(screen.getByText('3 of 3 beats: full.')).toBeInTheDocument();
    fireEvent.keyDown(entry, { key: 'Enter' });
    expect(formatRhythm(onAnswer.mock.calls[0]?.[0] ?? [])).toBe('q 8 8 rq');
  });
});
