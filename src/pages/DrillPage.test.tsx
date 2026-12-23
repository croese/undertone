import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pitchToMidi } from '../engine/pitch';
import { drillById } from '../exercises/drills';
import {
  answerQuestion,
  nextQuestion,
  type SessionState,
  startSession,
} from '../exercises/framework/session';
import type { Answer, Mode, Question } from '../exercises/framework/types';
import { type IntervalData, intervalGenerator } from '../exercises/generators/interval';
import { createFsrsScheduler } from '../srs/scheduler';
import { weakSpotKey } from '../srs/weakSpots';
import { db } from '../state/db';
import { useInputStore } from '../state/inputStore';
import { useProgressStore } from '../state/progressStore';
import { renderApp, testServices } from '../test/renderApp';

// A fixed seed, so each test knows which question comes up.
vi.mock('../exercises/framework/rng', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../exercises/framework/rng')>()),
  randomSeed: () => 1234,
}));

const DRILL = 'intervals.seconds-thirds';
const solve = (q: Question) => intervalGenerator.solve(q as Question<IntervalData>);

function firstQuestion(mode: Mode, length: number) {
  const drill = drillById(DRILL);
  if (!drill) throw new Error('missing drill');
  return startSession({ drill, tier: 0, mode, length, seed: 1234 }).current;
}

async function start(mode: Mode, length: number) {
  const services = testServices('none');
  const utils = renderApp(`/drills/${DRILL}?mode=${mode}&questions=${length}`, services);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Start' }));
  return { ...utils, services, user };
}

describe('Drill page', () => {
  beforeEach(async () => {
    await Promise.all([
      db.srsItems.clear(),
      db.sessions.clear(),
      db.attempts.clear(),
      db.mistakes.clear(),
    ]);
    useProgressStore.setState({
      loaded: true,
      items: new Map(),
      mistakes: [],
      focusSessions: [],
      scheduler: createFsrsScheduler({ fuzz: false }),
    });
  });

  it('targeted drill (?focus=): only the confused pair, practice-only', async () => {
    const key = weakSpotKey('interval', 'm3', 'M3');
    renderApp(
      `/drills/${DRILL}?mode=read&tier=0&questions=2&focus=${encodeURIComponent(key)}`,
      testServices('none'),
    );
    expect(screen.getByTestId('targeted')).toHaveTextContent(
      /Weak spot: M3 \/ m3\. Only these two come up/,
    );
    // Mode and level are fixed by the weak spot.
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByText(/Read: name what’s on the staff · level 1/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Start' }));
    for (let i = 0; i < 2; i++) {
      const answers = within(screen.getByRole('group', { name: 'Answers' })).getAllByRole('button');
      expect(answers.map((b) => b.textContent.replace(/^\d/, ''))).toEqual(['m3', 'M3']);
      await user.click(answers[0] as HTMLElement);
      await user.click(screen.getByRole('button', { name: i === 1 ? 'Finish' : 'Next' }));
    }
    expect(screen.getByRole('link', { name: 'Back to weak spots' })).toBeInTheDocument();
    await vi.waitFor(async () => {
      expect(await db.sessions.count()).toBe(1);
    });
    expect((await db.sessions.toArray())[0]?.itemId).toBe(`weak:${key}`);
    expect(await db.srsItems.count()).toBe(0);
    expect(screen.queryByTestId('next-review')).not.toBeInTheDocument();
    expect(useProgressStore.getState().focusSessions).toHaveLength(1);
  });

  it('targeted drill: names the note values mixed up in words', () => {
    const key = weakSpotKey('noteValue-sum', 'q~ q', 'q');
    renderApp(`/drills/rhythm.values?mode=read&tier=0&focus=${encodeURIComponent(key)}`);
    expect(screen.getByTestId('targeted')).toHaveTextContent(
      'Weak spot: quarter note / quarter tied to quarter.',
    );
  });

  it('says so for an unknown drill', () => {
    renderApp('/drills/nope');
    expect(screen.getByRole('heading', { name: 'Drill not found' })).toBeInTheDocument();
  });

  it('offers the modes and levels, prefilled from the URL', () => {
    renderApp(`/drills/${DRILL}?mode=hear&tier=1&questions=5`);
    expect(screen.getByRole('heading', { name: 'Seconds and thirds' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Hear/ })).toBeChecked();
    expect(screen.getByLabelText('Level')).toHaveValue('1');
    expect(screen.getByLabelText('Questions')).toHaveValue('5');
    expect(screen.getByRole('option', { name: /1\. Treble clef.*\(new\)/ })).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /2\. Treble and bass.*\(locked\)/ }),
    ).toBeInTheDocument();
  });

  it('read mode: answer, see feedback, finish, and get a review date', async () => {
    const q = firstQuestion('read', 2);
    const right = solve(q);
    if (right.kind !== 'choice') throw new Error('expected a choice');
    const { user } = await start('read', 2);
    expect(screen.getByText('Read · Question 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Name this interval.' })).toBeInTheDocument();

    // Number keys pick an answer.
    const index =
      q.input.kind === 'choice' ? q.input.options.findIndex((o) => o.id === right.id) : -1;
    await user.keyboard(String(index + 1));
    const feedback = screen.getByRole('region', { name: 'Feedback' });
    expect(within(feedback).getByText('Correct')).toBeInTheDocument();
    expect(within(feedback).getByText(/^Yes:/)).toBeInTheDocument();
    expect(within(feedback).getByRole('button', { name: 'Next' })).toHaveFocus();
    await user.keyboard('{Enter}');

    // Second question: choose a wrong answer on purpose.
    expect(screen.getByText('Read · Question 2 of 2')).toBeInTheDocument();
    const second = screen.getByRole('group', { name: 'Answers' });
    const buttons = within(second).getAllByRole('button');
    const q2 = startSessionAfter(right);
    const wrongButton = buttons.find((b) => b.getAttribute('aria-label') !== q2) ?? buttons[0];
    await user.click(wrongButton as HTMLElement);
    expect(screen.getByText('Not quite')).toBeInTheDocument();
    expect(screen.getByText(/^It's a /)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));

    expect(await screen.findByTestId('next-review')).toHaveTextContent(
      /Rated Again\. Next review: tomorrow/,
    );
    expect(screen.getByText('1 / 2 correct')).toBeInTheDocument();
    expect(screen.getByText(/Mistakes/)).toBeInTheDocument();
    expect(useProgressStore.getState().items.has(`${DRILL}/0/read`)).toBe(true);
    expect(await db.attempts.count()).toBe(2);

    // Practise again restarts with the same choices.
    await user.click(screen.getByRole('button', { name: 'Practise again' }));
    expect(screen.getByText('Read · Question 1 of 2')).toBeInTheDocument();
  });

  it('write mode: type the note on the staff and press Enter', async () => {
    const q = firstQuestion('write', 1);
    const end = (q.data as IntervalData).end;
    const { user } = await start('write', 1);
    expect(screen.getByRole('heading', { name: /^Write a / })).toBeInTheDocument();
    const entry = screen.getByRole('group', { name: 'Your answer' });
    act(() => {
      entry.focus();
    });
    await user.keyboard(end.letter.toLowerCase());
    if (end.accidental > 0) await user.keyboard('#'.repeat(end.accidental));
    if (end.accidental < 0) await user.keyboard('-'.repeat(-end.accidental));
    fireEvent.keyDown(entry, { key: 'Enter' });
    expect(screen.getByText('Correct')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(await screen.findByTestId('next-review')).toHaveTextContent(/Rated Easy/);
  });

  it('play mode: play both notes on the keyboard, one after the other', async () => {
    const q = firstQuestion('play', 1);
    const d = q.data as IntervalData;
    const { services } = await start('play', 1);
    expect(screen.getByText(/Waiting for 2 notes/)).toBeInTheDocument();
    const tap = (midi: number) => {
      act(() => {
        services.midi.press(midi, 'midi');
        services.midi.release(midi, 'midi');
      });
    };
    // The on-screen piano is asked to show the octaves the answer needs.
    const [low, high] = [pitchToMidi(d.start), pitchToMidi(d.end)].sort((a, b) => a - b);
    const focus = useInputStore.getState().pianoFocus;
    expect(focus?.[0]).toBe((low as number) - ((low as number) % 12));
    expect(focus?.[1]).toBeGreaterThanOrEqual(high as number);
    tap(pitchToMidi(d.start));
    expect(screen.getByText(/Heard: .* \(1 of 2\)/)).toBeInTheDocument();
    tap(pitchToMidi(d.end));
    expect(screen.getByText('Correct')).toBeInTheDocument();
  });

  it('play mode: Start over forgets the notes so far', async () => {
    const { services, user } = await start('play', 1);
    act(() => {
      services.midi.press(30, 'midi');
      services.midi.release(30, 'midi');
    });
    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.getByText(/Waiting for 2 notes/)).toBeInTheDocument();
  });

  it('clears the piano focus for other modes and when leaving', async () => {
    const { unmount } = await start('play', 1);
    expect(useInputStore.getState().pianoFocus).not.toBeNull();
    unmount();
    expect(useInputStore.getState().pianoFocus).toBeNull();
    await start('read', 1);
    expect(useInputStore.getState().pianoFocus).toBeNull();
  });

  it('hear mode: shows answer buttons and a Play again button, but no staff', async () => {
    await start('hear', 1);
    expect(screen.getByRole('button', { name: 'Play the sound again' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Question/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Play the sound again' }));
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Answers' })).getAllByRole(
        'button',
      )[0] as HTMLElement,
    );
    expect(screen.getByRole('button', { name: /Hear the answer/ })).toBeInTheDocument();
  });
});

/** The long label of the second question's right answer (after answering the first correctly). */
function startSessionAfter(firstAnswer: Answer): string {
  const drill = drillById(DRILL);
  if (!drill) throw new Error('missing drill');
  let s = startSession({ drill, tier: 0, mode: 'read', length: 2, seed: 1234 });
  s = answerAndNext(s, firstAnswer);
  const right = solve(s.current);
  const option =
    s.current.input.kind === 'choice'
      ? s.current.input.options.find((o) => o.id === (right as { id: string }).id)
      : undefined;
  return option?.longLabel ?? '';
}

function answerAndNext(s: SessionState, a: Answer): SessionState {
  return nextQuestion(answerQuestion(s, a, 1));
}
