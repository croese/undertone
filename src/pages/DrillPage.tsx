/**
 * One drill: choose mode, tier and length, run a session, then see the summary and the next review.
 * URL parameters prefill the choices (?mode=hear&tier=1&questions=5), so links can start specific practice.
 */
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { drillById } from '../exercises/drills';
import type { Drill } from '../exercises/framework/drill';
import { randomSeed } from '../exercises/framework/rng';
import { type SessionPlan, type SessionState, summarize } from '../exercises/framework/session';
import type { Mode } from '../exercises/framework/types';
import { isTierOpen, itemId, type SessionOutcome } from '../srs/items';
import { useProgressStore } from '../state/progressStore';
import { Button } from '../ui/components/Button';
import { DrillRunner } from '../ui/components/Drill/DrillRunner';
import { itemStatus } from '../ui/components/Drill/itemStatus';
import { MODE_INFO } from '../ui/components/Drill/modes';
import { useNow } from '../ui/useNow';
import { SessionSummary } from '../ui/components/Drill/SessionSummary';
import styles from './Page.module.css';

const LENGTHS = [5, 10, 20];

export function DrillPage() {
  const { id = '' } = useParams();
  const drill = drillById(id);
  if (!drill) {
    return (
      <>
        <h1>Drill not found</h1>
        <p>
          There’s no drill called “{id}”. <Link to="/drills">See all drills</Link>.
        </p>
      </>
    );
  }
  return <DrillView key={drill.id} drill={drill} />;
}

type Phase =
  | { kind: 'setup' }
  | { kind: 'running'; plan: SessionPlan }
  | { kind: 'done'; state: SessionState; outcome: SessionOutcome | null; error: boolean };

function DrillView({ drill }: { drill: Drill }) {
  const [search] = useSearchParams();
  const items = useProgressStore((s) => s.items);
  const recordSession = useProgressStore((s) => s.recordSession);
  const urlMode = search.get('mode');
  const [mode, setMode] = useState<Mode>(
    drill.modes.find((m) => m === urlMode) ?? drill.modes[0] ?? 'read',
  );
  const urlTier = Number(search.get('tier'));
  const [tier, setTier] = useState(Number.isInteger(urlTier) && drill.tiers[urlTier] ? urlTier : 0);
  const urlLength = Number(search.get('questions'));
  const [length, setLength] = useState(urlLength > 0 && urlLength <= 50 ? urlLength : 10);
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  const now = useNow();

  const start = () => {
    setPhase({ kind: 'running', plan: { drill, tier, mode, length, seed: randomSeed() } });
  };

  const finish = (state: SessionState) => {
    setPhase({ kind: 'done', state, outcome: null, error: false });
    recordSession(state).then(
      (outcome) => {
        setPhase({ kind: 'done', state, outcome, error: false });
      },
      () => {
        setPhase({ kind: 'done', state, outcome: null, error: true });
      },
    );
  };

  return (
    <>
      <p className={styles.muted}>
        <Link to="/drills">Drills</Link> · Chapter {drill.chapter} (book §{drill.section})
      </p>
      <h1>{drill.title}</h1>
      {phase.kind === 'setup' && (
        <section className={styles.card}>
          <p>{drill.description}</p>
          <fieldset className={styles.fieldset}>
            <legend className={styles.fieldLabel}>Mode</legend>
            {drill.modes.map((m) => (
              <label key={m} className={styles.check}>
                <input
                  type="radio"
                  name="mode"
                  value={m}
                  checked={mode === m}
                  onChange={() => {
                    setMode(m);
                  }}
                />
                <strong>{MODE_INFO[m].name}</strong>: {MODE_INFO[m].hint}
              </label>
            ))}
          </fieldset>
          <div className={styles.field}>
            <label htmlFor="drill-tier">Level</label>
            <select
              id="drill-tier"
              value={tier}
              onChange={(e) => {
                setTier(Number(e.target.value));
              }}
            >
              {drill.tiers.map((t, i) => {
                const status = itemStatus(
                  items.get(itemId({ drillId: drill.id, tier: i, mode })),
                  isTierOpen(items, drill.id, i, mode),
                  now,
                );
                return (
                  <option key={t.label} value={i}>
                    {i + 1}. {t.label} ({status})
                  </option>
                );
              })}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="drill-length">Questions</label>
            <select
              id="drill-length"
              value={length}
              onChange={(e) => {
                setLength(Number(e.target.value));
              }}
            >
              {[...new Set([...LENGTHS, length])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </select>
          </div>
          <Button variant="primary" onClick={start}>
            Start
          </Button>
        </section>
      )}
      {phase.kind === 'running' && <DrillRunner plan={phase.plan} onFinish={finish} />}
      {phase.kind === 'done' && (
        <>
          <SessionSummary summary={summarize(phase.state)} outcome={phase.outcome} />
          {phase.error && (
            <p className={styles.bad} role="alert">
              Couldn’t save this session’s progress.
            </p>
          )}
          <div className={styles.row}>
            <Button variant="primary" onClick={start}>
              Practise again
            </Button>
            <Button
              onClick={() => {
                setPhase({ kind: 'setup' });
              }}
            >
              Change mode or level
            </Button>
          </div>
        </>
      )}
    </>
  );
}
