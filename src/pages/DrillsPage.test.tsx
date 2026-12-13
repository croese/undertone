import { screen, within } from '@testing-library/react';
import { useProgressStore } from '../state/progressStore';
import { renderApp } from '../test/renderApp';
import { DAY, item } from '../test/srsFixtures';

describe('Drills page', () => {
  it('lists drills by chapter with each mode’s progress', () => {
    const now = Date.now();
    useProgressStore.setState({
      loaded: true,
      items: new Map([
        ['intervals.perfect/0/read', item('intervals.perfect', 0, 'read', now - DAY)],
        ['intervals.perfect/1/read', item('intervals.perfect', 1, 'read', now + DAY)],
      ]),
    });
    renderApp('/drills');
    expect(screen.getByRole('heading', { name: 'Chapter 5' })).toBeInTheDocument();
    const card = screen
      .getByRole('link', { name: 'Perfect 4ths, 5ths and octaves' })
      .closest('article');
    expect(card).not.toBeNull();
    const modes = within(card as HTMLElement)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(modes).toEqual([
      'Read: 2 of 3 tiers started, 1 due',
      'Write: not started',
      'Hear: not started',
      'Play: not started',
    ]);
  });
});
