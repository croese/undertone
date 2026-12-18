// M8b: the annotated playback engine's UI: the timeline, its chord chart, following playback, and the lesson
// widgets built on it.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { ServicesProvider } from '../../../app/ServicesProvider';
import { sequence, type Timeline } from '../../../engine/timeline';
import { testServices } from '../../../test/renderApp';
import { PhraseDiagram } from '../Lesson/PhraseDiagram';
import { PopSketch } from '../Lesson/PopSketch';
import { FormTimeline } from './FormTimeline';
import { clip, usePlayhead } from './usePlayback';

const t: Timeline = {
  rows: [
    {
      name: 'Sections',
      spans: sequence([
        ['A', 8, 'A, bars 1–2'],
        ['B', 8, 'B, bars 3–4'],
      ]),
    },
  ],
  length: 16,
  beatsPerBar: 4,
  secondsPerBeat: 0.5,
};

/** Services whose playTimed "starts" at once, at a clock the test moves. */
function setup(ui: ReactNode) {
  const services = testServices('none');
  const played: unknown[] = [];
  vi.spyOn(services.audio, 'playTimed').mockImplementation((notes, _c, opts) => {
    played.push(notes);
    opts?.onStart?.(performance.now());
    return () => undefined;
  });
  render(
    <MemoryRouter>
      <ServicesProvider services={services}>{ui}</ServicesProvider>
    </MemoryRouter>,
  );
  return { played };
}

describe('FormTimeline', () => {
  it('marks the span sounding now, and says it in words', () => {
    render(<FormTimeline timeline={t} beat={9} />);
    const now = screen.getByLabelText('B, bars 3–4');
    expect(now).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('Now playing: B, bars 3–4')).toBeInTheDocument();
  });

  it('says nothing when nothing plays, and makes spans buttons when they can be played', () => {
    const onSelect = vi.fn();
    render(<FormTimeline timeline={t} beat={null} onSelect={onSelect} />);
    expect(screen.queryByText(/Now playing/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play A, bars 1–2' }));
    expect(onSelect).toHaveBeenCalledWith(0);
  });

  it('draws a row of many short spans as a chart, each 12-bar section in lines of four bars', () => {
    const chords = {
      name: 'Chords',
      spans: Array.from({ length: 24 }, (_, i) => ({
        start: i * 4,
        end: i * 4 + 4,
        label: i % 2 ? 'IV' : 'I',
      })),
    };
    const long: Timeline = {
      ...t,
      length: 96,
      rows: [
        {
          name: 'Sections',
          spans: sequence([
            ['Chorus 1', 48],
            ['Chorus 2', 48],
          ]),
        },
        chords,
      ],
    };
    render(<FormTimeline timeline={long} beat={50} />);
    const chart = screen.getByRole('table', { name: 'Chords' });
    const rows = within(chart).getAllByRole('row');
    expect(rows).toHaveLength(6);
    for (const row of rows) expect(within(row).getAllByRole('cell')).toHaveLength(4);
    expect(
      within(chart)
        .getAllByRole('rowheader')
        .map((h) => h.textContent),
    ).toEqual(['Chorus 1', '', '', 'Chorus 2', '', '']);
    expect(
      within(chart).getByRole('rowheader', { name: 'Chorus 1, bars 5–8' }),
    ).toBeInTheDocument();
    expect(within(chart).getByLabelText('Bar 13: I')).toHaveAttribute('aria-current', 'true');
  });
});

describe('following playback', () => {
  it('clips notes to a window, moved to start at 0, leaving out notes held into it', () => {
    const notes = [
      { midis: [60], start: 0, length: 3 },
      { midis: [62], start: 2, length: 2 },
      { midis: [64], start: 3.5, length: 2 },
    ];
    expect(clip(notes, 2, 4)).toEqual([
      { midis: [62], start: 0, length: 2 },
      { midis: [64], start: 1.5, length: 0.5 },
    ]);
  });

  it('turns the clock into a beat each frame, and stops at the end', () => {
    vi.useFakeTimers();
    let clock = 1000;
    function Probe({ origin, until }: { origin: number | null; until?: number }) {
      const beat = usePlayhead(t, origin, { until: until ?? null, now: () => clock });
      return <span data-testid="beat">{beat === null ? 'none' : String(beat)}</span>;
    }
    const { rerender } = render(<Probe origin={null} />);
    expect(screen.getByTestId('beat')).toHaveTextContent('none');
    rerender(<Probe origin={1000} />);
    clock = 3000; // 2 s = 4 beats
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(screen.getByTestId('beat')).toHaveTextContent('4');
    clock = 1000 + 8500; // past the 8 s piece
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(screen.getByTestId('beat')).toHaveTextContent('none');
    // A section played alone stops at its own end.
    clock = 1000;
    rerender(<Probe origin={1000} until={2000} />);
    clock = 2500;
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(screen.getByTestId('beat')).toHaveTextContent('none');
    vi.useRealTimers();
  });
});

describe('lesson widgets', () => {
  it('PhraseDiagram: plays one phrase from the timeline, and hides the analysis in a quiz', () => {
    const { played } = setup(
      <PhraseDiagram keyName="G major" phrases="step-down/hc-plain step-down/pac-passing" quiz />,
    );
    expect(screen.getByText('Show the analysis')).toBeInTheDocument();
    expect(screen.queryByText(/parallel period/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play Phrase 2' }));
    expect(played).toHaveLength(1);
    fireEvent.click(screen.getByText('Show the analysis'));
    expect(screen.getByText(/begin alike, so it’s a parallel period/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Cadences' })).toBeInTheDocument();
  });

  it('PopSketch: says whether the section is open or closed, and explains the form', () => {
    setup(<PopSketch form="aaba" keyName="F major" />);
    expect(screen.getByText(/AABA, the 32-bar song form/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Play B \(bridge\)/ }));
    expect(screen.getByText(/B \(bridge\): It ends on V, not I, so it’s open/)).toBeInTheDocument();
  });
});
