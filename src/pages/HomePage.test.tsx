import { act, screen } from '@testing-library/react';
import { useProgressStore } from '../state/progressStore';
import { renderApp } from '../test/renderApp';
import { DAY, item } from '../test/srsFixtures';

describe('Home page', () => {
  it('shows how many reviews are due, or when the next one is', () => {
    const now = Date.now();
    useProgressStore.setState({ loaded: false, items: new Map() });
    renderApp('/');
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute(
      'href',
      '/practice',
    );
    expect(screen.getAllByText('Loading…')).toHaveLength(2);

    act(() => {
      useProgressStore.setState({
        loaded: true,
        items: new Map([['d/0/read', item('d', 0, 'read', now + 3 * DAY)]]),
      });
    });
    expect(screen.getByTestId('due-count')).toHaveTextContent(
      /Nothing due\. Next review in 3 days/,
    );

    act(() => {
      useProgressStore.setState({
        items: new Map([
          ['d/0/read', item('d', 0, 'read', now - DAY)],
          ['d/0/hear', item('d', 0, 'hear', now - DAY)],
        ]),
      });
    });
    expect(screen.getByTestId('due-count')).toHaveTextContent('2 drills due for review.');
    expect(screen.getByRole('link', { name: 'Review now' })).toHaveAttribute(
      'href',
      '/practice?only=review',
    );
  });

  it('lists the strongest weak spots and links to the page', () => {
    const now = Date.now();
    const mistake = (expected: string, given: string) => ({
      drillId: 'intervals.seconds-thirds',
      tier: 0,
      mode: 'hear' as const,
      topic: 'interval',
      expected,
      given,
      date: now - DAY,
    });
    useProgressStore.setState({ loaded: true, items: new Map(), mistakes: [], focusSessions: [] });
    renderApp('/');
    expect(screen.getByTestId('weak-spots')).toHaveTextContent(/None yet/);
    act(() => {
      useProgressStore.setState({ mistakes: [mistake('m3', 'M3'), mistake('M3', 'm3')] });
    });
    expect(screen.getByTestId('weak-spots')).toHaveTextContent('M3 / m3 (Intervals)');
    expect(screen.getByRole('link', { name: 'See weak spots' })).toHaveAttribute(
      'href',
      '/weak-spots',
    );
  });
});
