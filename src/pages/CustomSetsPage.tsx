/**
 * Custom practice sets (M4b): the list. Make a set from any drills, levels and modes, run it, edit or delete
 * it, and move sets between browsers as JSON files (ui/components/CustomSets/customSetFile.ts).
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { DRILLS } from '../exercises/drills';
import type { CustomSetRow } from '../state/db';
import { useCustomSetStore } from '../state/customSetStore';
import { Button } from '../ui/components/Button';
import {
  exportSets,
  parseSetsFile,
  SetFileError,
  setFileName,
} from '../ui/components/CustomSets/customSetFile';
import { downloadFile } from '../ui/components/MidiExport/downloadFile';
import styles from './Page.module.css';

type Status = { ok: boolean; text: string } | null;

function download(sets: readonly CustomSetRow[]) {
  const now = Date.now();
  downloadFile(
    new TextEncoder().encode(exportSets(sets, now)),
    setFileName(sets, now),
    'application/json',
  );
}

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? '' : 's'}`;
}

export function CustomSetsPage() {
  const loaded = useCustomSetStore((s) => s.loaded);
  const sets = useCustomSetStore((s) => s.sets);
  const remove = useCustomSetStore((s) => s.remove);
  const importSets = useCustomSetStore((s) => s.importSets);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);

  const choose = async (input: HTMLInputElement) => {
    const chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    try {
      const parsed = parseSetsFile(await chosen.text(), DRILLS);
      const { added, updated } = await importSets(parsed.sets);
      const parts = [
        added > 0 ? `${plural(added, 'set')} added` : '',
        updated > 0 ? `${plural(updated, 'set')} updated` : '',
      ].filter(Boolean);
      const dropped =
        parsed.droppedEntries > 0
          ? ` ${plural(parsed.droppedEntries, 'block')} left out: this version of the app doesn’t have those drills.`
          : '';
      setStatus({ ok: true, text: `${parts.join(', ')}.${dropped}` });
    } catch (e) {
      setStatus({
        ok: false,
        text: e instanceof SetFileError ? e.message : 'That file couldn’t be read.',
      });
    }
  };

  if (!loaded) return <p>Loading your sets…</p>;

  return (
    <>
      <h1>Custom sets</h1>
      <p className={styles.lead}>
        Build your own practice session from any drills, levels and modes. A set runs like Practice
        today, one block per drill, and counts towards your reviews and mastery.
      </p>
      <div className={styles.row}>
        <Link className={styles.cta} to="/sets/new">
          New set
        </Link>
        <label className={styles.fileButton}>
          Import sets…
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              void choose(e.currentTarget);
            }}
          />
        </label>
        {sets.length > 1 && (
          <Button
            onClick={() => {
              download(sets);
            }}
          >
            Export all
          </Button>
        )}
      </div>
      {status && (
        <p role={status.ok ? 'status' : 'alert'} className={status.ok ? styles.ok : styles.bad}>
          {status.text}
        </p>
      )}
      {sets.length === 0 ? (
        <p className={styles.muted}>
          No sets yet. Make one, or import a file someone shared with you.
        </p>
      ) : (
        <ul className={styles.list} aria-label="Your sets">
          {sets.map((s) => (
            <li key={s.id} className={styles.card}>
              <h2>
                <Link to={`/sets/${s.id}`}>{s.name}</Link>
              </h2>
              <p className={styles.muted}>
                {plural(s.entries.length, 'block')} of {s.questions} questions
              </p>
              {confirming === s.id ? (
                <div className={styles.row} role="group" aria-label={`Delete “${s.name}”?`}>
                  <Button
                    variant="primary"
                    onClick={() => {
                      void remove(s.id);
                      setConfirming(null);
                    }}
                  >
                    Delete “{s.name}”
                  </Button>
                  <Button
                    onClick={() => {
                      setConfirming(null);
                    }}
                  >
                    Keep it
                  </Button>
                </div>
              ) : (
                <div className={styles.row}>
                  <Link className={styles.cta} to={`/sets/${s.id}`}>
                    Run
                  </Link>
                  <Link to={`/sets/${s.id}/edit`}>Edit</Link>
                  <Button
                    onClick={() => {
                      download([s]);
                    }}
                  >
                    Export
                  </Button>
                  <Button
                    onClick={() => {
                      setConfirming(s.id);
                    }}
                  >
                    Delete…
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
