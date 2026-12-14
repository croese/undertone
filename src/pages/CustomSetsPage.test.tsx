import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFsrsScheduler } from '../srs/scheduler';
import { type CustomSetRow, db } from '../state/db';
import { useCustomSetStore } from '../state/customSetStore';
import { useProgressStore } from '../state/progressStore';
import { exportSets } from '../ui/components/CustomSets/customSetFile';
import { renderApp } from '../test/renderApp';
import { T0 } from '../test/srsFixtures';

const saved: CustomSetRow = {
  id: 'set-1',
  name: 'Clef warm-up',
  questions: 5,
  entries: [{ drillId: 'notes.treble', tier: 0, mode: 'read' }],
  createdAt: T0,
  updatedAt: T0,
};

async function answerBlock(user: ReturnType<typeof userEvent.setup>, questions: number) {
  for (let i = 0; i < questions; i++) {
    const answers = screen.queryByRole('group', { name: 'Answers' });
    await user.click(
      answers
        ? (within(answers).getAllByRole('button')[0] as HTMLElement)
        : screen.getByRole('button', { name: /^Check/ }),
    );
    await user.click(screen.getByRole('button', { name: i === questions - 1 ? 'Finish' : 'Next' }));
  }
}

describe('Custom sets', () => {
  beforeEach(async () => {
    await Promise.all([
      db.customSets.clear(),
      db.srsItems.clear(),
      db.sessions.clear(),
      db.attempts.clear(),
      db.mistakes.clear(),
    ]);
    useCustomSetStore.setState({ loaded: true, sets: [] });
    useProgressStore.setState({
      loaded: true,
      items: new Map(),
      mistakes: [],
      focusSessions: [],
      lessonRecords: [],
      scheduler: createFsrsScheduler({ fuzz: false }),
    });
  });

  it('makes a set from drills, levels and modes, and saves it', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/drills');
    await user.click(screen.getByRole('link', { name: 'Make a custom set' }));
    await user.click(screen.getByRole('link', { name: 'New set' }));
    const save = screen.getByRole('button', { name: 'Save set' });
    expect(save).toBeDisabled();

    await user.type(screen.getByLabelText('Name'), 'Clefs');
    await user.selectOptions(screen.getByLabelText('Drill'), 'notes.bass');
    await user.selectOptions(screen.getByLabelText('Level'), '1');
    await user.selectOptions(screen.getByLabelText('Mode'), 'write');
    await user.click(screen.getByRole('button', { name: 'Add block' }));
    expect(screen.getByRole('button', { name: 'Add block' })).toBeDisabled();
    expect(screen.getByText('Already in the set.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Drill'), 'notes.treble');
    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const blocks = screen.getByRole('list', { name: 'Blocks' });
    expect(within(blocks).getAllByRole('listitem')).toHaveLength(2);
    await user.click(within(blocks).getByRole('button', { name: /^Move up: Treble/ }));
    expect(within(blocks).getAllByRole('listitem')[0]).toHaveTextContent(/^Treble clef notes/);
    await user.click(save);
    expect(await screen.findByRole('heading', { name: 'Clefs', level: 1 })).toBeInTheDocument();

    const [set] = useCustomSetStore.getState().sets;
    expect(set).toMatchObject({
      name: 'Clefs',
      entries: [
        // Changing drill keeps the mode (and resets the level).
        { drillId: 'notes.treble', tier: 0, mode: 'write' },
        { drillId: 'notes.bass', tier: 1, mode: 'write' },
      ],
    });
    expect(router.state.location.pathname).toBe(`/sets/${set?.id ?? ''}`);
    expect(await db.customSets.count()).toBe(1);
  });

  it('runs a set block by block, grading each into its SRS item', async () => {
    useCustomSetStore.setState({ sets: [saved] });
    const user = userEvent.setup();
    renderApp('/sets');
    await user.click(screen.getByRole('link', { name: 'Run' }));
    expect(screen.getByText('1 block of 5 questions.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await answerBlock(user, 5);
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(
      screen.getByRole('heading', { name: 'Clef warm-up: done', level: 1 }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(useProgressStore.getState().items.has('notes.treble/0/read')).toBe(true);
    });
  });

  it('imports a file, and updates a set it already has', async () => {
    useCustomSetStore.setState({ sets: [saved] });
    const file = exportSets([
      { ...saved, name: 'Clef warm-up v2' },
      {
        ...saved,
        id: 'set-2',
        name: 'Later',
        entries: [...saved.entries, { drillId: 'nope', tier: 0, mode: 'read' }],
      },
    ]);
    const user = userEvent.setup();
    renderApp('/sets');
    await user.upload(
      screen.getByLabelText('Import sets…'),
      new File([file], 'sets.json', { type: 'application/json' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      '1 set added, 1 set updated. 1 block left out',
    );
    expect(useCustomSetStore.getState().sets.map((s) => s.name)).toEqual([
      'Clef warm-up v2',
      'Later',
    ]);

    await user.upload(
      screen.getByLabelText('Import sets…'),
      new File(['{"hello":1}'], 'x.json', { type: 'application/json' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('practice-sets file');
  });

  it('deletes a set after asking', async () => {
    await db.customSets.put(saved);
    useCustomSetStore.setState({ sets: [saved] });
    const user = userEvent.setup();
    renderApp('/sets');
    await user.click(screen.getByRole('button', { name: 'Delete…' }));
    await user.click(screen.getByRole('button', { name: 'Delete “Clef warm-up”' }));
    expect(screen.getByText(/No sets yet/)).toBeInTheDocument();
    expect(await db.customSets.count()).toBe(0);
  });

  it('edits an existing set, and says when one is missing', async () => {
    useCustomSetStore.setState({ sets: [saved] });
    const user = userEvent.setup();
    renderApp('/sets/set-1/edit');
    expect(screen.getByLabelText('Name')).toHaveValue('Clef warm-up');
    await user.click(screen.getByRole('button', { name: /^Remove: Treble/ }));
    expect(screen.getByRole('button', { name: 'Save set' })).toBeDisabled();

    renderApp('/sets/missing');
    expect(screen.getByRole('heading', { name: 'Set not found' })).toBeInTheDocument();
  });
});
