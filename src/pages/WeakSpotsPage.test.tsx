import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MistakeRecord } from '../srs/weakSpots';
import { weakSpotKey } from '../srs/weakSpots';
import { useProgressStore } from '../state/progressStore';
import { renderApp, testServices } from '../test/renderApp';
import { DAY } from '../test/srsFixtures';

const NOW = Date.now();

function mistake(
  expected: string,
  given: string,
  daysAgo: number,
  extra: Partial<MistakeRecord> = {},
): MistakeRecord {
  return {
    drillId: 'intervals.seconds-thirds',
    tier: 0,
    mode: 'hear',
    topic: 'interval',
    expected,
    given,
    date: NOW - daysAgo * DAY,
    ...extra,
  };
}

describe('Weak Spots page', () => {
  beforeEach(() => {
    useProgressStore.setState({ loaded: true, items: new Map(), mistakes: [], focusSessions: [] });
  });

  it('is reachable from the nav and says when there is nothing to show', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('link', { name: 'Weak spots' }));
    expect(screen.getByRole('heading', { name: 'Weak spots', level: 1 })).toBeInTheDocument();
    expect(screen.getByTestId('no-weak-spots')).toBeInTheDocument();
  });

  it('groups weak spots by topic, strongest first, with a trend and a targeted drill', () => {
    useProgressStore.setState({
      mistakes: [
        mistake('m3', 'M3', 1),
        mistake('M3', 'm3', 0),
        mistake('m3', 'M3', 9),
        mistake('Perfect authentic (PAC)', 'Imperfect authentic (IAC)', 2, {
          drillId: 'cadences',
          topic: 'cadence',
          mode: 'hear',
        }),
      ],
    });
    renderApp('/weak-spots', testServices('none'));
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Intervals',
      'Cadences',
    ]);
    const intervals = screen.getByRole('region', { name: 'Intervals' });
    expect(within(intervals).getByText('M3 / m3')).toBeInTheDocument();
    expect(
      within(intervals).getByText(
        /m3 answered as M3 ×2, M3 as m3 · last today · Seconds and thirds, hear/,
      ),
    ).toBeInTheDocument();
    expect(
      within(intervals).getByRole('img', {
        name: 'Mistakes per week, oldest first: 0, 0, 0, 0, 1, 2',
      }),
    ).toBeInTheDocument();
    const link = within(intervals).getByRole('link', { name: 'Practise M3 / m3' });
    const url = new URL(link.getAttribute('href') ?? '', 'http://x');
    expect(url.pathname).toBe('/drills/intervals.seconds-thirds');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      mode: 'hear',
      tier: '0',
      questions: '10',
      focus: weakSpotKey('interval', 'm3', 'M3'),
    });
  });

  it('a weak spot cleared by a good targeted session disappears', () => {
    useProgressStore.setState({ mistakes: [mistake('m3', 'M3', 2)] });
    renderApp('/weak-spots', testServices('none'));
    expect(screen.getByText('M3 / m3')).toBeInTheDocument();
    act(() => {
      useProgressStore.setState({
        focusSessions: [{ key: weakSpotKey('interval', 'm3', 'M3'), accuracy: 1, date: NOW - DAY }],
      });
    });
    expect(screen.getByTestId('no-weak-spots')).toBeInTheDocument();
  });
});
