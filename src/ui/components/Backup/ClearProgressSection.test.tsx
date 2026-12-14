import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../state/db';
import { useLessonStore } from '../../../state/lessonStore';
import { useProgressStore } from '../../../state/progressStore';
import { useSettingsStore } from '../../../state/settingsStore';
import { item } from '../../../test/srsFixtures';
import { ResetDrill } from '../Drill/ResetDrill';
import { ClearProgressSection } from './ClearProgressSection';

async function clearDb() {
  await Promise.all(db.tables.map((t) => t.clear()));
}

async function seed() {
  const now = Date.now();
  await db.srsItems.bulkPut([
    item('notes.treble', 0, 'read', now),
    item('intervals.perfect', 0, 'read', now),
  ]);
  await useProgressStore.getState().load();
  useLessonStore.setState({ opened: { 'octave-registers': now } });
}

beforeEach(async () => {
  await clearDb();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await clearDb();
});

describe('ClearProgressSection', () => {
  it('asks first, then clears progress and lesson state but keeps settings', async () => {
    await seed();
    useSettingsStore.setState({ theme: 'dark' });
    render(<ClearProgressSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear progress…' }));
    const confirm = screen.getByRole('group', { name: 'Confirm clearing progress' });
    expect(confirm).toHaveTextContent('can’t be undone');
    expect(screen.getByLabelText(/Keep my settings/)).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Clear my progress' }));
    await screen.findByText(/Progress cleared/);
    expect(await db.srsItems.count()).toBe(0);
    expect(useProgressStore.getState().items.size).toBe(0);
    expect(useLessonStore.getState().opened).toEqual({});
    expect(useSettingsStore.getState().theme).toBe('dark');
  });

  it('can reset the settings too', async () => {
    await seed();
    useSettingsStore.setState({ theme: 'dark' });
    render(<ClearProgressSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear progress…' }));
    fireEvent.click(screen.getByLabelText(/Keep my settings/));
    fireEvent.click(screen.getByRole('button', { name: 'Clear progress and settings' }));
    await screen.findByText('Progress and settings cleared.');
    expect(useSettingsStore.getState().theme).toBe(useSettingsStore.getInitialState().theme);
  });

  it('offers a backup download before clearing', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    render(<ClearProgressSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear progress…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download a backup first' }));
    await screen.findByRole('button', { name: 'Backup downloaded ✓' });
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('cancel leaves everything as it was', async () => {
    await seed();
    render(<ClearProgressSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear progress…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('group', { name: 'Confirm clearing progress' })).toBeNull();
    expect(await db.srsItems.count()).toBe(2);
  });
});

describe('ResetDrill', () => {
  it('shows only with progress, and resets just that drill after confirming', async () => {
    await seed();
    const { rerender } = render(<ResetDrill drillId="notes.bass" title="Bass clef" />);
    expect(screen.queryByRole('button', { name: 'Reset this drill…' })).toBeNull();

    rerender(<ResetDrill drillId="notes.treble" title="Treble clef" />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset this drill…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset “Treble clef”' }));
    await screen.findByText(/was reset/);
    expect((await db.srsItems.toArray()).map((i) => i.drillId)).toEqual(['intervals.perfect']);
    expect(useProgressStore.getState().items.size).toBe(1);
  });
});
