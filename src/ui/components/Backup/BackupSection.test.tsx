import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { exportBackup } from '../../../state/backup';
import { useBackupStore } from '../../../state/backupStore';
import { db } from '../../../state/db';
import { useProgressStore } from '../../../state/progressStore';
import { DAY, item } from '../../../test/srsFixtures';
import { BackupReminder } from './BackupReminder';
import { BackupSection } from './BackupSection';

async function clearDb() {
  await Promise.all(db.tables.map((t) => t.clear()));
}

beforeEach(async () => {
  await clearDb();
  useBackupStore.setState({ lastBackupAt: null });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await clearDb();
});

function chooseFile(text: string) {
  const input = screen.getByLabelText('Restore from a file…');
  const file = new File([text], 'backup.json', { type: 'application/json' });
  fireEvent.change(input, { target: { files: [file] } });
}

describe('BackupSection', () => {
  it('downloads a backup and remembers when', async () => {
    let blob: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blob = b as Blob;
      return 'blob:test';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });
    await db.srsItems.put(item('notes.treble', 0, 'read', Date.now()));

    render(<BackupSection />);
    expect(screen.getByText(/No backup made yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Download backup' }));

    await screen.findByText('Backup downloaded.');
    expect(clicked[0]).toMatch(/^undertone-backup-\d{4}-\d\d-\d\d\.json$/);
    const json = JSON.parse(await (blob as Blob).text()) as { tables: { srsItems: unknown[] } };
    expect(json.tables.srsItems).toHaveLength(1);
    expect(useBackupStore.getState().lastBackupAt).not.toBeNull();
    expect(screen.getByText(/Last backup:/)).toBeInTheDocument();
  });

  it('restores a chosen file after confirming, merging by default', async () => {
    await db.srsItems.put(item('notes.treble', 0, 'read', Date.now()));
    const file = await exportBackup(db, Date.now() - 3 * DAY);
    await db.srsItems.clear();
    await db.srsItems.put(item('notes.bass', 0, 'read', Date.now()));

    render(<BackupSection />);
    chooseFile(JSON.stringify(file));
    const group = await screen.findByRole('group', { name: 'Restore backup' });
    expect(group).toHaveTextContent('0 sessions, 1 drill level.');
    expect(screen.getByLabelText(/Merge with my progress/)).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Merge backup' }));
    await screen.findByText(/merged with your progress/);
    expect(await db.srsItems.count()).toBe(2);
    expect(useProgressStore.getState().items.size).toBe(2);
    expect(useBackupStore.getState().lastBackupAt).toBe(file.exportedAt);
  });

  it('can replace instead', async () => {
    const file = await exportBackup(db);
    await db.srsItems.put(item('notes.bass', 0, 'read', Date.now()));

    render(<BackupSection />);
    chooseFile(JSON.stringify(file));
    fireEvent.click(await screen.findByLabelText(/Replace everything here/));
    fireEvent.click(screen.getByRole('button', { name: 'Replace my progress' }));
    await screen.findByText(/now the backup’s/);
    expect(await db.srsItems.count()).toBe(0);
  });

  it('explains a file it can’t use, and changes nothing', async () => {
    await db.srsItems.put(item('notes.bass', 0, 'read', Date.now()));
    render(<BackupSection />);
    chooseFile('{"some":"thing"}');
    expect(await screen.findByRole('status')).toHaveTextContent('isn’t an Undertone backup');
    expect(screen.queryByRole('group', { name: 'Restore backup' })).toBeNull();
    await waitFor(async () => {
      expect(await db.srsItems.count()).toBe(1);
    });
  });
});

describe('BackupReminder', () => {
  const renderReminder = () =>
    render(
      <MemoryRouter>
        <BackupReminder />
      </MemoryRouter>,
    );

  it('shows only once there is progress and no recent backup', () => {
    useProgressStore.setState({ items: new Map(), lessonRecords: [] });
    const { unmount } = renderReminder();
    expect(screen.queryByTestId('backup-reminder')).toBeNull();
    unmount();

    useProgressStore.setState({
      items: new Map([['d/0/read', item('d', 0, 'read', Date.now())]]),
    });
    renderReminder();
    expect(screen.getByTestId('backup-reminder')).toHaveTextContent(
      'Your progress lives only in this browser.',
    );
    expect(screen.getByRole('link', { name: 'Download a backup' })).toHaveAttribute(
      'href',
      '/settings#backup',
    );
  });

  it('hides after a recent backup', () => {
    useProgressStore.setState({
      items: new Map([['d/0/read', item('d', 0, 'read', Date.now())]]),
    });
    useBackupStore.setState({ lastBackupAt: Date.now() - DAY });
    renderReminder();
    expect(screen.queryByTestId('backup-reminder')).toBeNull();
  });
});
