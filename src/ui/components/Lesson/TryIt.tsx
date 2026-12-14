/**
 * The end of a lesson (PLAN §8 step 3): a short drill on what it taught. Finishing it (any score) marks the
 * lesson done; the session is saved without an SRS grade, and its mistakes count towards weak spots
 * (DECISIONS.md "M4 decisions").
 */
import { useState } from 'react';
import { Link } from 'react-router';
import type { Lesson } from '../../../content/curriculum';
import { drillById } from '../../../exercises/drills';
import { randomSeed } from '../../../exercises/framework/rng';
import {
  type SessionPlan,
  type SessionState,
  summarize,
} from '../../../exercises/framework/session';
import { useProgressStore } from '../../../state/progressStore';
import { Button } from '../Button';
import { DrillRunner } from '../Drill/DrillRunner';
import { MODE_INFO } from '../Drill/modes';
import styles from './Lesson.module.css';

type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; plan: SessionPlan }
  | { kind: 'done'; state: SessionState; error: boolean };

export function TryIt({ lesson, done }: { lesson: Lesson; done: boolean }) {
  const recordLessonSession = useProgressStore((s) => s.recordLessonSession);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const { tryIt } = lesson;
  const drill = drillById(tryIt.drill);
  if (!drill) return null;
  const mode = MODE_INFO[tryIt.mode];
  const fullDrill = `/drills/${drill.id}?mode=${tryIt.mode}&tier=${String(tryIt.tier)}`;

  const start = () => {
    setPhase({
      kind: 'running',
      plan: {
        drill,
        tier: tryIt.tier,
        mode: tryIt.mode,
        length: tryIt.questions,
        seed: randomSeed(),
      },
    });
  };

  const finish = (state: SessionState) => {
    setPhase({ kind: 'done', state, error: false });
    recordLessonSession(state, lesson.id).catch(() => {
      setPhase({ kind: 'done', state, error: true });
    });
  };

  return (
    <section className={styles.widget} aria-labelledby="try-it-h">
      <h2 id="try-it-h">Try it</h2>
      {phase.kind === 'idle' && (
        <>
          <p>
            {tryIt.questions} questions from <strong>{drill.title}</strong> ({mode.name}:{' '}
            {mode.hint}).
            {done
              ? ' You’ve done this one; try it again any time.'
              : ' Finish them to complete the lesson.'}
          </p>
          <Button variant="primary" onClick={start}>
            Start
          </Button>
        </>
      )}
      {phase.kind === 'running' && <DrillRunner plan={phase.plan} onFinish={finish} />}
      {phase.kind === 'done' && (
        <TryItResult
          state={phase.state}
          error={phase.error}
          fullDrill={fullDrill}
          onAgain={start}
        />
      )}
    </section>
  );
}

function TryItResult({
  state,
  error,
  fullDrill,
  onAgain,
}: {
  state: SessionState;
  error: boolean;
  fullDrill: string;
  onAgain: () => void;
}) {
  const summary = summarize(state);
  return (
    <>
      <p role="status">
        <strong>
          {summary.correct} of {summary.total} right.
        </strong>{' '}
        {error ? '' : 'Lesson complete ✓'}
      </p>
      {error && (
        <p role="alert" className={styles.caption}>
          Couldn’t save this. The lesson isn’t marked done yet; try again.
        </p>
      )}
      <p>
        <Button onClick={onAgain}>Try again</Button>{' '}
        <Link to={fullDrill}>Practise the full drill</Link>
      </p>
    </>
  );
}
