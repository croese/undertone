import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLessonStore } from '../state/lessonStore';
import { useProgressStore } from '../state/progressStore';
import { item, T0 } from '../test/srsFixtures';
import { renderApp } from '../test/renderApp';

describe('Course page', () => {
  beforeEach(() => {
    useLessonStore.setState({ opened: { 'octave-registers': T0 } });
    const mastered = item('notes.treble', 0, 'read', T0);
    useProgressStore.setState({
      loaded: true,
      items: new Map([[mastered.id, { ...mastered, card: { ...mastered.card, stability: 30 } }]]),
      lessonRecords: [{ lessonId: 'pitch-and-the-staff', accuracy: 0.8, date: T0 }],
    });
  });

  it('shows chapters, lessons with their status, and drill mastery', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/');
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Course',
      }),
    );
    expect(screen.getByRole('heading', { name: 'Course', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/1 of \d+ lessons done/)).toBeInTheDocument();

    const ch1 = screen.getByRole('region', { name: 'Chapter 1: Basic Concepts' });
    const first = within(ch1)
      .getByRole('link', { name: '1.1–1.2 Pitch and the staff' })
      .closest('li');
    expect(first).toHaveTextContent('Done');
    expect(first).toHaveTextContent(/Treble clef notes\s*Mastered/);
    expect(
      within(ch1).getByRole('link', { name: '1.3 Octave registers' }).closest('li'),
    ).toHaveTextContent('Started');
    expect(
      within(ch1).getByRole('link', { name: '1.4 Accidentals' }).closest('li'),
    ).toHaveTextContent('Not started');
    expect(within(ch1).getByText(/1 of 7 drills mastered/)).toBeInTheDocument();

    // Every chapter with drills now has lessons; later chapters say when theirs come.
    const ch6 = screen.getByRole('region', { name: 'Chapter 6: Triads' });
    expect(within(ch6).queryByText(/coming in/)).toBeNull();
    expect(within(ch6).getByRole('link', { name: '6.5 Sus chords' })).toBeInTheDocument();
    expect(within(ch6).getByRole('link', { name: 'Triad qualities' })).toBeInTheDocument();
    const later = screen.getByRole('region', { name: 'Later chapters' });
    expect(
      within(later).getByText(/Chapter 32: Impressionism and Extended Tonality/),
    ).toHaveTextContent('coming in M9');

    await user.click(within(ch1).getByRole('link', { name: '1.4 Accidentals' }));
    // The lesson page itself is tested in LessonPage.test.tsx.
    expect(router.state.location.pathname).toBe('/course/accidentals');
  });
});
