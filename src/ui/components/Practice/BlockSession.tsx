/**
 * Runs a list of practice blocks one after another (Practice today, Review due, custom sets): each block is
 * one drill tier in one mode, saved as soon as it ends, so stopping halfway keeps what was done. A block
 * with a `focus` (a weak spot) runs the narrowed drill and is saved practice-only, without an SRS grade.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { drillById } from '../../../exercises/drills';
import { randomSeed } from '../../../exercises/framework/rng';
import {
  type SessionPlan,
  type SessionState,
  summarize,
} from '../../../exercises/framework/session';
import type { SessionOutcome } from '../../../srs/items';
import type { PracticeBlock } from '../../../srs/practice';
import { useProgressStore } from '../../../state/progressStore';
import { Button } from '../Button';
import { DrillRunner } from '../Drill/DrillRunner';
import { SessionSummary } from '../Drill/SessionSummary';
import { targetedDrill } from '../WeakSpots/targeted';
import styles from '../../../pages/Page.module.css';

type Phase =
  | { kind: 'block'; index: number; plan: SessionPlan }
  | { kind: 'between'; index: number; state: SessionState; outcome: SessionOutcome | null }
  | { kind: 'done' };

function planFor(b: PracticeBlock | undefined): SessionPlan | null {
  const drill = b && drillById(b.drillId);
  if (!b || !drill) return null;
  const focused = b.focus ? targetedDrill(drill, b.tier, b.focus) : null;
  return {
    drill: focused?.drill ?? drill,
    tier: b.tier,
    mode: b.mode,
    length: b.questions,
    seed: randomSeed(),
  };
}

export function BlockSession({
  heading,
  blocks,
  title,
  after,
}: {
  heading: string;
  /** Fixed for the session: the caller doesn't change it once started. */
  blocks: readonly PracticeBlock[];
  title: (b: PracticeBlock) => string;
  /** Links shown when it's done. */
  after?: React.ReactNode;
}) {
  const recordSession = useProgressStore((s) => s.recordSession);
  const recordFocusSession = useProgressStore((s) => s.recordFocusSession);
  const [phase, setPhase] = useState<Phase>(() => {
    const plan = planFor(blocks[0]);
    return plan ? { kind: 'block', index: 0, plan } : { kind: 'done' };
  });
  const [results, setResults] = useState<{ correct: number; total: number }[]>([]);

  const runBlock = (index: number) => {
    const plan = planFor(blocks[index]);
    setPhase(plan ? { kind: 'block', index, plan } : { kind: 'done' });
  };

  const finishBlock = (index: number, state: SessionState) => {
    const s = summarize(state);
    setResults((r) => [...r, { correct: s.correct, total: s.total }]);
    setPhase({ kind: 'between', index, state, outcome: null });
    const focus = blocks[index]?.focus;
    if (focus) {
      void recordFocusSession(state, focus).catch(() => undefined);
      return;
    }
    void recordSession(state).then(
      (outcome) => {
        setPhase((p) => (p.kind === 'between' && p.index === index ? { ...p, outcome } : p));
      },
      () => undefined,
    );
  };

  if (phase.kind === 'block') {
    const b = blocks[phase.index];
    return (
      <>
        <h1>{heading}</h1>
        <p className={styles.muted}>
          Block {phase.index + 1} of {blocks.length}
          {b ? `: ${title(b)}` : ''}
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
              else runBlock(phase.index + 1);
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
        {after ?? (
          <>
            <Link to="/">Back to Home</Link> · <Link to="/drills">Drills</Link>
          </>
        )}
      </p>
    </>
  );
}
