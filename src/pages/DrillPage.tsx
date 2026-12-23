/**
 * One drill: choose mode, tier and length, run a session, then see the summary and the next review.
 * URL parameters prefill the choices (?mode=hear&tier=1&questions=5), so links can start specific practice.
 *
 * With `?focus=<weak spot key>` (M3b) it's a targeted drill: mode and tier come from the URL, the drill is
 * narrowed to the confused pair, and the session is practice-only (saved, but no SRS grade).
 */
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { drillById } from '../exercises/drills';
import { type Drill, isExtraSection } from '../exercises/framework/drill';
import { randomSeed } from '../exercises/framework/rng';
import { type SessionPlan, type SessionState, summarize } from '../exercises/framework/session';
import type { Mode } from '../exercises/framework/types';
import { isTierOpen, itemId, type SessionOutcome } from '../srs/items';
import { useProgressStore } from '../state/progressStore';
import { Button } from '../ui/components/Button';
import { DrillRunner } from '../ui/components/Drill/DrillRunner';
import { targetedDrill, type TargetedDrill } from '../ui/components/WeakSpots/targeted';
import { pairLabel } from '../ui/components/WeakSpots/weakSpotText';
import { itemStatus } from '../ui/components/Drill/itemStatus';
import { MODE_INFO } from '../ui/components/Drill/modes';
import { useNow } from '../ui/useNow';
import { SessionSummary } from '../ui/components/Drill/SessionSummary';
import { ResetDrill } from '../ui/components/Drill/ResetDrill';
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

function TargetedNotice({ target }: { target: TargetedDrill }) {
  const { topic, expected, given } = target.confusion;
  const pair = pairLabel({ topic, pair: [expected, given].sort() as [string, string] });
  return (
    <p className={styles.notice} data-testid="targeted">
      <strong>Weak spot: {pair}.</strong>{' '}
      {target.narrowed
        ? 'Only these two come up in this session.'
        : 'This session uses the drill as it is; it can’t be narrowed to just these two.'}{' '}
      Practice only: your review schedule doesn’t change. At 90% or better this weak spot clears.
    </p>
  );
}

type Phase =
  | { kind: 'setup' }
  | { kind: 'running'; plan: SessionPlan }
  | { kind: 'done'; state: SessionState; outcome: SessionOutcome | null; error: boolean };

function DrillView({ drill }: { drill: Drill }) {
  const [search] = useSearchParams();
  const items = useProgressStore((s) => s.items);
  const recordSession = useProgressStore((s) => s.recordSession);
  const recordFocusSession = useProgressStore((s) => s.recordFocusSession);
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
  const focusKey = search.get('focus');
  const [target] = useState(() => (focusKey ? targetedDrill(drill, tier, focusKey) : null));

  const start = () => {
    setPhase({
      kind: 'running',
      plan: { drill: target?.drill ?? drill, tier, mode, length, seed: randomSeed() },
    });
  };

  const finish = (state: SessionState) => {
    setPhase({ kind: 'done', state, outcome: null, error: false });
    if (target && focusKey) {
      recordFocusSession(state, focusKey).catch(() => {
        setPhase({ kind: 'done', state, outcome: null, error: true });
      });
      return;
    }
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
        <Link to="/drills">Drills</Link> · Chapter {drill.chapter}{' '}
        {isExtraSection(drill.section) ? '(an extra, not in the book)' : `(book §${drill.section})`}
      </p>
      <h1>{drill.title}</h1>
      {target && <TargetedNotice target={target} />}
      {phase.kind === 'setup' && (
        <section className={styles.card}>
          <p>{drill.description}</p>
          {target ? (
            <p className={styles.muted}>
              {MODE_INFO[mode].name}: {MODE_INFO[mode].hint} · level {tier + 1}
            </p>
          ) : (
            <>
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
            </>
          )}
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
      {phase.kind === 'setup' && !target && (
        <>
          <p className={styles.muted}>
            <Link to={`/sets/new?drill=${drill.id}`}>Start a custom set with this drill</Link>
          </p>
          <ResetDrill drillId={drill.id} title={drill.title} />
        </>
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
            {target ? (
              <Link to="/weak-spots">Back to weak spots</Link>
            ) : (
              <Button
                onClick={() => {
                  setPhase({ kind: 'setup' });
                }}
              >
                Change mode or level
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}
