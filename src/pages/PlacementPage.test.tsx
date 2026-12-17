import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFsrsScheduler } from '../srs/scheduler';
import { db } from '../state/db';
import { useLessonStore } from '../state/lessonStore';
import { usePlacementStore } from '../state/placementStore';
import { useProgressStore } from '../state/progressStore';
import { renderApp } from '../test/renderApp';
import { T0 } from '../test/srsFixtures';

describe('Placement page', () => {
  beforeEach(async () => {
    await Promise.all([db.srsItems.clear(), db.settings.clear()]);
    usePlacementStore.setState(usePlacementStore.getInitialState(), true);
    useLessonStore.setState({ opened: {} });
    useProgressStore.setState({
      loaded: true,
      items: new Map(),
      mistakes: [],
      focusSessions: [],
      lessonRecords: [],
      scheduler: createFsrsScheduler({ fuzz: false }),
    });
  });

  it('is offered on Home to someone with no progress yet', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    const card = screen.getByRole('region', { name: 'New here?' });
    await user.click(within(card).getByRole('link', { name: 'Take the placement test' }));
    expect(router.state.location.pathname).toBe('/placement');
    expect(screen.getByRole('heading', { name: 'Placement test', level: 1 })).toBeInTheDocument();
  });

  it('is not offered on Home once a lesson is done', () => {
    useProgressStore.setState({
      lessonRecords: [{ lessonId: 'pitch-and-the-staff', accuracy: 1, date: T0 }],
    });
    renderApp('/');
    expect(screen.queryByRole('region', { name: 'New here?' })).toBeNull();
  });

  it('asks one question at a time, and stops after a chapter of skipped lessons', async () => {
    const user = userEvent.setup();
    renderApp('/placement');
    await user.click(screen.getByRole('button', { name: 'Start the test' }));
    expect(screen.getByText(/Chapter 1: Basic Concepts \(1 of 22\)/)).toBeInTheDocument();

    // Answer the first question (any answer), then skip the rest of chapter 1.
    const answers = screen.queryByRole('group', { name: 'Answers' });
    await user.click(
      answers
        ? (within(answers).getAllByRole('button')[0] as HTMLElement)
        : screen.getByRole('button', { name: /^Check/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    for (;;) {
      const skip = screen.queryByRole('button', { name: 'I don’t know this' });
      if (!skip) break;
      await user.click(skip);
    }
    await screen.findByRole('heading', { name: 'Placement test: results' });

    expect(screen.getByText(/No lessons placed out this time/)).toHaveTextContent(
      'The test stopped in Chapter 1: Basic Concepts.',
    );
    expect(screen.getByRole('link', { name: 'Pitch and the staff' })).toBeInTheDocument();
    expect(usePlacementStore.getState().last).toMatchObject({ placed: [], stoppedAt: 1 });
    expect(useProgressStore.getState().items.size).toBe(0);
  });

  it('can stop early and shows earlier results on the intro', async () => {
    usePlacementStore.getState().record({ at: T0, placed: ['pitch-and-the-staff'], stoppedAt: 2 });
    const user = userEvent.setup();
    renderApp('/placement');
    expect(screen.getByText(/placed out of 1 lesson\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start the test' }));
    await user.click(screen.getByRole('button', { name: 'Stop and see my results' }));
    expect(
      await screen.findByRole('heading', { name: 'Placement test: results' }),
    ).toBeInTheDocument();
    // A later attempt only adds: the earlier lesson stays placed out.
    expect(usePlacementStore.getState().placed).toEqual(['pitch-and-the-staff']);
  });

  it('shows placed lessons as Placed out on the course map, counted as done', () => {
    usePlacementStore.getState().record({ at: T0, placed: ['octave-registers'], stoppedAt: 2 });
    renderApp('/course');
    expect(screen.getByText(/1 of \d+ lessons done/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '1.3 Octave registers' }).closest('li'),
    ).toHaveTextContent('Placed out');
    expect(screen.getByRole('link', { name: 'Take the placement test' })).toBeInTheDocument();
  });
});
