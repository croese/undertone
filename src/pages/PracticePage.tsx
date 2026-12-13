/**
 * Practice today (PLAN §6) and Review due: a short list of blocks, each one drill tier in one mode,
 * run one after another. `?only=review` runs just the due reviews. Each block is saved as soon as it
 * ends, so stopping halfway keeps what was done.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DRILLS, drillById } from '../exercises/drills';
import { randomSeed } from '../exercises/framework/rng';
import { type SessionPlan, type SessionState, summarize } from '../exercises/framework/session';
import type { SessionOutcome } from '../srs/items';
import { buildPractice, type PracticeBlock, reviewQueue } from '../srs/practice';
import { useProgressStore } from '../state/progressStore';
import { useSettingsStore } from '../state/settingsStore';
import { Button } from '../ui/components/Button';
import { DrillRunner } from '../ui/components/Drill/DrillRunner';
import { MODE_INFO } from '../ui/components/Drill/modes';
import { SessionSummary } from '../ui/components/Drill/SessionSummary';
import { useNow } from '../ui/useNow';
import styles from './Page.module.css';

const DRILL_INFO = DRILLS.map((d) => ({
  id: d.id,
  modes: d.modes,
  tierCount: d.tiers.length,
  chapter: d.chapter,
}));
const MINUTES = [5, 10, 15, 20, 30];

type Phase =
  | { kind: 'overview' }
  | { kind: 'block'; index: number; plan: SessionPlan }
  | { kind: 'between'; index: number; state: SessionState; outcome: SessionOutcome | null }
  | { kind: 'done' };

function blockTitle(b: PracticeBlock): string {
  const drill = drillById(b.drillId);
  const tier = drill?.tiers[b.tier];
  return `${drill?.title ?? b.drillId} · ${MODE_INFO[b.mode].name}${tier ? ` · level ${b.tier + 1}` : ''}`;
}

export function PracticePage() {
  const [search] = useSearchParams();
  const reviewOnly = search.get('only') === 'review';
  const loaded = useProgressStore((s) => s.loaded);
  const items = useProgressStore((s) => s.items);
  const recordSession = useProgressStore((s) => s.recordSession);
  const minutes = useSettingsStore((s) => s.practiceMinutes);
  const setSettings = useSettingsStore((s) => s.set);
  const [phase, setPhase] = useState<Phase>({ kind: 'overview' });
  // The plan is fixed once practice starts, so finishing blocks doesn't reshuffle what's left.
  const [frozen, setFrozen] = useState<PracticeBlock[] | null>(null);
  const [results, setResults] = useState<{ correct: number; total: number }[]>([]);
  const now = useNow();
  const live = useMemo(
    () =>
      reviewOnly
        ? reviewQueue(items.values(), now)
        : buildPractice({ drills: DRILL_INFO, items, now, minutes }),
    [reviewOnly, items, minutes, now],
  );
  const blocks = frozen ?? live;
  const heading = reviewOnly ? 'Review due' : 'Practice today';

  const runBlock = (index: number, list: PracticeBlock[]) => {
    const b = list[index];
    const drill = b && drillById(b.drillId);
    if (!b || !drill) {
      setPhase({ kind: 'done' });
      return;
    }
    setPhase({
      kind: 'block',
      index,
      plan: { drill, tier: b.tier, mode: b.mode, length: b.questions, seed: randomSeed() },
    });
  };

  const finishBlock = (index: number, state: SessionState) => {
    const s = summarize(state);
    setResults((r) => [...r, { correct: s.correct, total: s.total }]);
    setPhase({ kind: 'between', index, state, outcome: null });
    void recordSession(state).then(
      (outcome) => {
        setPhase((p) => (p.kind === 'between' && p.index === index ? { ...p, outcome } : p));
      },
      () => undefined,
    );
  };

  if (!loaded) return <p>Loading your progress…</p>;

  if (phase.kind === 'overview') {
    return (
      <>
        <h1>{heading}</h1>
        {!reviewOnly && (
          <div className={styles.field}>
            <label htmlFor="practice-minutes">Session length</label>
            <select
              id="practice-minutes"
              value={minutes}
              onChange={(e) => {
                setSettings({ practiceMinutes: Number(e.target.value) });
              }}
            >
              {MINUTES.map((m) => (
                <option key={m} value={m}>
                  about {m} minutes
                </option>
              ))}
            </select>
          </div>
        )}
        {blocks.length === 0 ? (
          <p className={styles.lead}>
            {reviewOnly
              ? 'Nothing is due. Come back later, or try something new in Practice today.'
              : 'You’re all caught up: nothing is due and there’s no new material yet.'}{' '}
            <Link to="/drills">Browse the drills</Link>.
          </p>
        ) : (
          <section className={styles.card}>
            <p>
              {blocks.length} short block{blocks.length === 1 ? '' : 's'} of{' '}
              {blocks[0]?.questions ?? 0} questions
              {reviewOnly ? '' : ': reviews that are due, then new material'}.
            </p>
            <ol className={styles.list} aria-label="Blocks">
              {blocks.map((b) => (
                <li key={`${b.drillId}/${b.tier}/${b.mode}`}>
                  {blockTitle(b)} <span className={styles.muted}>({b.reason})</span>
                </li>
              ))}
            </ol>
            <Button
              variant="primary"
              onClick={() => {
                setFrozen(blocks);
                setResults([]);
                runBlock(0, blocks);
              }}
            >
              Start
            </Button>
          </section>
        )}
      </>
    );
  }

  if (phase.kind === 'block') {
    const b = blocks[phase.index];
    return (
      <>
        <h1>{heading}</h1>
        <p className={styles.muted}>
          Block {phase.index + 1} of {blocks.length}
          {b ? `: ${blockTitle(b)}` : ''}
        </p>
        <DrillRunner
          key={phase.index}
          plan={phase.plan}
          onFinish={(state) => {
            finishBlock(phase.index, state);
          }}
        />
      </>
    );
  }

  if (phase.kind === 'between') {
    const last = phase.index + 1 >= blocks.length;
    return (
      <>
        <h1>{heading}</h1>
        <p className={styles.muted}>
          Block {phase.index + 1} of {blocks.length} done
        </p>
        <SessionSummary summary={summarize(phase.state)} outcome={phase.outcome} />
        <div className={styles.row}>
          <Button
            variant="primary"
            autoFocus
            onClick={() => {
              if (last) setPhase({ kind: 'done' });
              else runBlock(phase.index + 1, blocks);
            }}
          >
            {last ? 'Finish' : 'Next block'}
          </Button>
          {!last && (
            <Button
              onClick={() => {
                setPhase({ kind: 'done' });
              }}
            >
              Stop here
            </Button>
          )}
        </div>
      </>
    );
  }

  const correct = results.reduce((n, r) => n + r.correct, 0);
  const total = results.reduce((n, r) => n + r.total, 0);
  return (
    <>
      <h1>{heading}: done</h1>
      <p className={styles.lead}>
        {results.length} block{results.length === 1 ? '' : 's'}, {correct} of {total} answers
        correct. Your progress is saved.
      </p>
      <p>
        <Link to="/">Back to Home</Link> · <Link to="/drills">Drills</Link>
      </p>
    </>
  );
}
