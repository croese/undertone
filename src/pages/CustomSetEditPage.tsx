/**
 * Make or edit a custom practice set (M4b): a name, questions per block, and the blocks, each one drill
 * level in one mode. `/sets/new`, or `/sets/:id/edit`; `?drill=<id>` starts the first block picker on a drill.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { DRILLS, drillById } from '../exercises/drills';
import type { Drill } from '../exercises/framework/drill';
import type { Mode } from '../exercises/framework/types';
import type { CustomSetEntry, CustomSetRow } from '../state/db';
import { newSetId, useCustomSetStore } from '../state/customSetStore';
import { Button } from '../ui/components/Button';
import {
  DEFAULT_QUESTIONS,
  MAX_ENTRIES,
  MAX_NAME,
  normalizeSet,
  QUESTION_CHOICES,
  sameEntry,
} from '../ui/components/CustomSets/customSetFile';
import { MODE_INFO } from '../ui/components/Drill/modes';
import { blockTitle } from '../ui/components/Practice/blockTitle';
import styles from './Page.module.css';

const CHAPTERS = [...new Set(DRILLS.map((d) => d.chapter))];

export function CustomSetEditPage() {
  const { id } = useParams();
  const loaded = useCustomSetStore((s) => s.loaded);
  const existing = useCustomSetStore((s) => s.sets.find((x) => x.id === id));
  if (!loaded) return <p>Loading your sets…</p>;
  if (id !== undefined && !existing) {
    return (
      <>
        <h1>Set not found</h1>
        <p>
          There’s no set with that id here. <Link to="/sets">See your sets</Link>.
        </p>
      </>
    );
  }
  return <Editor key={id ?? 'new'} existing={existing} />;
}

function Editor({ existing }: { existing: CustomSetRow | undefined }) {
  const save = useCustomSetStore((s) => s.save);
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const startDrill = drillById(search.get('drill') ?? '') ?? DRILLS[0];
  const [name, setName] = useState(existing?.name ?? '');
  const [questions, setQuestions] = useState(existing?.questions ?? DEFAULT_QUESTIONS);
  const [entries, setEntries] = useState<CustomSetEntry[]>(existing?.entries ?? []);
  const [drill, setDrill] = useState<Drill | undefined>(startDrill);
  const [tier, setTier] = useState(0);
  const [mode, setMode] = useState<Mode>(startDrill?.modes[0] ?? 'read');
  const [saving, setSaving] = useState(false);

  const pending: CustomSetEntry | null = drill ? { drillId: drill.id, tier, mode } : null;
  const duplicate = pending !== null && entries.some((e) => sameEntry(e, pending));
  const full = entries.length >= MAX_ENTRIES;
  const canSave = name.trim().length > 0 && entries.length > 0 && !saving;

  const pickDrill = (next: Drill | undefined) => {
    setDrill(next);
    setTier(0);
    if (next && !next.modes.includes(mode)) setMode(next.modes[0] ?? 'read');
  };

  const move = (index: number, by: number) => {
    const next = [...entries];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + by, 0, moved);
    setEntries(next);
  };

  const submit = async () => {
    setSaving(true);
    const now = Date.now();
    const row = normalizeSet({
      id: existing?.id ?? newSetId(),
      name,
      questions,
      entries,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    try {
      await save(row);
      void navigate(`/sets/${row.id}`);
    } catch {
      setSaving(false);
    }
  };

  return (
    <>
      <p className={styles.muted}>
        <Link to="/sets">Custom sets</Link>
      </p>
      <h1>{existing ? `Edit “${existing.name}”` : 'New set'}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) void submit();
        }}
      >
        <div className={styles.field}>
          <label htmlFor="set-name">Name</label>
          <input
            id="set-name"
            type="text"
            maxLength={MAX_NAME}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="set-questions">Questions per block</label>
          <select
            id="set-questions"
            value={questions}
            onChange={(e) => {
              setQuestions(Number(e.target.value));
            }}
          >
            {QUESTION_CHOICES.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </div>

        <section className={styles.card} aria-labelledby="add-h">
          <h2 id="add-h">Add a block</h2>
          <div className={styles.field}>
            <label htmlFor="add-drill">Drill</label>
            <select
              id="add-drill"
              value={drill?.id ?? ''}
              onChange={(e) => {
                pickDrill(drillById(e.target.value));
              }}
            >
              {CHAPTERS.map((c) => (
                <optgroup key={c} label={`Chapter ${String(c)}`}>
                  {DRILLS.filter((d) => d.chapter === c).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {drill && (
            <>
              <div className={styles.field}>
                <label htmlFor="add-tier">Level</label>
                <select
                  id="add-tier"
                  value={tier}
                  onChange={(e) => {
                    setTier(Number(e.target.value));
                  }}
                >
                  {drill.tiers.map((t, i) => (
                    <option key={t.label} value={i}>
                      {i + 1}. {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="add-mode">Mode</label>
                <select
                  id="add-mode"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value as Mode);
                  }}
                >
                  {drill.modes.map((m) => (
                    <option key={m} value={m}>
                      {MODE_INFO[m].name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <Button
            type="button"
            disabled={!pending || duplicate || full}
            onClick={() => {
              if (pending) setEntries([...entries, pending]);
            }}
          >
            Add block
          </Button>{' '}
          {duplicate && <span className={styles.muted}>Already in the set.</span>}
          {full && <span className={styles.muted}>A set has at most {MAX_ENTRIES} blocks.</span>}
        </section>

        <section aria-labelledby="blocks-h">
          <h2 id="blocks-h">Blocks</h2>
          {entries.length === 0 ? (
            <p className={styles.muted}>None yet: add at least one.</p>
          ) : (
            <ol className={styles.list} aria-label="Blocks">
              {entries.map((e, i) => (
                <li key={`${e.drillId}/${String(e.tier)}/${e.mode}`}>
                  {blockTitle(e)}{' '}
                  <Button
                    type="button"
                    disabled={i === 0}
                    aria-label={`Move up: ${blockTitle(e)}`}
                    onClick={() => {
                      move(i, -1);
                    }}
                  >
                    ↑
                  </Button>{' '}
                  <Button
                    type="button"
                    aria-label={`Remove: ${blockTitle(e)}`}
                    onClick={() => {
                      setEntries(entries.filter((_, j) => j !== i));
                    }}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className={styles.row}>
          <Button type="submit" variant="primary" disabled={!canSave}>
            Save set
          </Button>
          <Link to={existing ? `/sets/${existing.id}` : '/sets'}>Cancel</Link>
        </div>
      </form>
    </>
  );
}
