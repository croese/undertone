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
    expect(screen.getByText('Loading…')).toBeInTheDocument();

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
});
