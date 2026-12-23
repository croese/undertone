import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFsrsScheduler } from '../srs/scheduler';
import { BLOCK_QUESTIONS } from '../srs/practice';
import { db } from '../state/db';
import { useProgressStore } from '../state/progressStore';
import { DEFAULT_SETTINGS, useSettingsStore } from '../state/settingsStore';
import { renderApp } from '../test/renderApp';
import { DAY, item } from '../test/srsFixtures';

async function answerBlock(user: ReturnType<typeof userEvent.setup>) {
  for (let i = 0; i < BLOCK_QUESTIONS; i++) {
    // Choice questions: pick the first option. Staff questions: check the empty staff.
    const answers = screen.queryByRole('group', { name: 'Answers' });
    await user.click(
      answers
        ? (within(answers).getAllByRole('button')[0] as HTMLElement)
        : screen.getByRole('button', { name: /^Check/ }),
    );
    await user.click(
      screen.getByRole('button', { name: i === BLOCK_QUESTIONS - 1 ? 'Finish' : 'Next' }),
    );
  }
}

describe('Practice page', () => {
  beforeEach(async () => {
    await Promise.all([
      db.srsItems.clear(),
      db.sessions.clear(),
      db.attempts.clear(),
      db.mistakes.clear(),
    ]);
    useSettingsStore.setState(DEFAULT_SETTINGS);
    useProgressStore.setState({
      loaded: true,
      items: new Map(),
      mistakes: [],
      focusSessions: [],
      scheduler: createFsrsScheduler({ fuzz: false }),
    });
  });

  it('waits for progress to load', () => {
    useProgressStore.setState({ loaded: false });
    renderApp('/practice');
    expect(screen.getByText('Loading your progress…')).toBeInTheDocument();
  });

  it('Practice today: plans new material, runs blocks and saves each one', async () => {
    const user = userEvent.setup();
    renderApp('/practice');
    expect(screen.getByRole('heading', { name: 'Practice today' })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Session length'), '5');
    expect(useSettingsStore.getState().practiceMinutes).toBe(5);
    const list = screen.getByRole('list', { name: 'Blocks' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(
      'Treble clef notes · Read · level 1 (new)',
    );
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByText(/Block 1 of 4: Treble clef notes · Read/)).toBeInTheDocument();

    await answerBlock(user);
    expect(screen.getByText('Block 1 of 4 done')).toBeInTheDocument();
    expect(await screen.findByTestId('next-review')).toBeInTheDocument();
    expect(useProgressStore.getState().items.has('notes.treble/0/read')).toBe(true);
    // Saving a block doesn't change the plan that's running.
    await user.click(screen.getByRole('button', { name: 'Next block' }));
    // Modes take turns: the earliest drill to hear is in chapter 2.
    expect(screen.getByText(/Block 2 of 4: Half and whole steps · Hear/)).toBeInTheDocument();
    await answerBlock(user);
    await user.click(screen.getByRole('button', { name: 'Stop here' }));
    expect(screen.getByRole('heading', { name: 'Practice today: done' })).toBeInTheDocument();
    expect(screen.getByText(/2 blocks, \d+ of 16 answers correct/)).toBeInTheDocument();
    expect(await db.sessions.count()).toBe(2);
  });

  it('Practice today: includes weak spots, run as practice-only targeted drills', async () => {
    const now = Date.now();
    useProgressStore.setState({
      mistakes: [
        {
          drillId: 'intervals.seconds-thirds',
          tier: 0,
          mode: 'read',
          topic: 'interval',
          expected: 'm3',
          given: 'M3',
          date: now - DAY,
        },
      ],
    });
    const user = userEvent.setup();
    renderApp('/practice');
    await user.selectOptions(screen.getByLabelText('Session length'), '5');
    const items = within(screen.getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[1]).toHaveTextContent(
      'Weak spot M3 / m3: Seconds and thirds · Read · level 1 (weak spot)',
    );
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await answerBlock(user);
    await user.click(screen.getByRole('button', { name: 'Next block' }));
    expect(screen.getByText(/Block 2 of 4: Weak spot M3 \/ m3/)).toBeInTheDocument();
    const answers = within(screen.getByRole('group', { name: 'Answers' })).getAllByRole('button');
    expect(answers.map((b) => b.textContent.replace(/^\d/, ''))).toEqual(['m3', 'M3']);
    await answerBlock(user);
    await vi.waitFor(async () => {
      expect(await db.sessions.where('itemId').startsWith('weak:').count()).toBe(1);
    });
    expect(useProgressStore.getState().items.has('intervals.seconds-thirds/0/read')).toBe(false);
  });

  it('Review due: runs only due items, or says nothing is due', () => {
    const now = Date.now();
    renderApp('/practice?only=review');
    expect(screen.getByText(/Nothing is due/)).toBeInTheDocument();
    act(() => {
      useProgressStore.setState({
        items: new Map([
          ['intervals.perfect/0/hear', item('intervals.perfect', 0, 'hear', now - DAY)],
          ['intervals.perfect/0/read', item('intervals.perfect', 0, 'read', now + DAY)],
        ]),
      });
    });
    const items = within(screen.getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Perfect 4ths, 5ths and octaves · Hear · level 1 (review)');
    expect(screen.queryByLabelText('Session length')).not.toBeInTheDocument();
  });
});
