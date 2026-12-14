import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LESSONS } from '../content/curriculum';
import { useLessonStore } from '../state/lessonStore';
import { useProgressStore } from '../state/progressStore';
import { renderApp } from '../test/renderApp';

/**
 * The lesson text suspends (`use()` on its module), so render inside an awaited act(): React then finishes the
 * suspended work, effects included, before the test looks. A plain render leaves it queued until the next act.
 */
async function renderLesson(id: string) {
  let result: ReturnType<typeof renderApp> | undefined;
  await act(async () => {
    result = renderApp(`/course/${id}`);
    await Promise.resolve();
  });
  if (!result) throw new Error('not rendered');
  return result;
}

describe('Lesson page', () => {
  beforeEach(() => {
    useLessonStore.setState({ opened: {} });
    useProgressStore.setState({ loaded: true, items: new Map(), lessonRecords: [] });
  });

  it.each(LESSONS.map((l) => [l.id, l] as const))('renders %s', async (_id, lesson) => {
    await renderLesson(lesson.id);
    expect(screen.getByRole('heading', { level: 1, name: lesson.title })).toBeInTheDocument();
    // The MDX text loads, with at least one section heading, and nothing fails to render.
    expect(await screen.findAllByRole('heading', { level: 2 })).not.toHaveLength(0);
    expect(screen.queryByText(/isn’t written yet/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Try it', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Further reading' })).toBeInTheDocument();
    for (const s of lesson.sections) {
      expect(
        screen.getAllByRole('link', { name: new RegExp(`§${s.number.replace('.', '\\.')}`) })
          .length,
      ).toBeGreaterThan(0);
    }
  });

  it('marks the lesson started when opened, and done after the try-it', async () => {
    const user = userEvent.setup();
    const lesson = LESSONS[0];
    if (!lesson) throw new Error('no lessons');
    const recordLessonSession = vi
      .spyOn(useProgressStore.getState(), 'recordLessonSession')
      .mockResolvedValue(undefined);
    useProgressStore.setState({ recordLessonSession });
    await renderLesson(lesson.id);
    expect(useLessonStore.getState().opened[lesson.id]).toBeDefined();
    expect(screen.getByText('Started')).toBeInTheDocument();
    const tryIt = screen.getByRole('region', { name: 'Try it' });
    await user.click(within(tryIt).getByRole('button', { name: 'Start' }));
    // Answer every question (right or wrong doesn't matter for "done").
    for (let i = 0; i < lesson.tryIt.questions; i++) {
      const answers = within(within(tryIt).getByRole('group', { name: 'Answers' })).getAllByRole(
        'button',
      );
      await user.click(answers[0] as HTMLElement);
      const next = within(tryIt).queryByRole('button', { name: /Next|Finish/ });
      if (next) await user.click(next);
    }
    expect(await within(tryIt).findByText(/Lesson complete/)).toBeInTheDocument();
    expect(recordLessonSession).toHaveBeenCalledWith(expect.anything(), lesson.id);
    act(() => {
      useProgressStore.setState({ lessonRecords: [{ lessonId: lesson.id, accuracy: 1, date: 1 }] });
    });
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('says when a lesson does not exist', () => {
    renderApp('/course/nope');
    expect(screen.getByRole('heading', { name: 'Lesson not found' })).toBeInTheDocument();
  });
});
