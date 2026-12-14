/**
 * The placement test (M4b; PLAN §6 "Placement test"): an optional, adaptive check for people who already
 * know some theory. One question at a time, lesson by lesson in course order; the plan and scoring are in
 * ui/components/Placement/placementPlan.ts.
 *
 * When it ends (or the learner stops), the passed lessons are recorded as placed out (placementStore) and
 * the drill tiers they were tested on are seeded into the review schedule with a three-week interval
 * (progressStore.recordPlacement). Answers aren't saved as sessions: a one-question check says too little
 * to grade a drill or count as a weak spot.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { chapterByNumber, LESSONS, lessonById } from '../content/curriculum';
import { DRILLS, drillById } from '../exercises/drills';
import { randomSeed } from '../exercises/framework/rng';
import type { SessionState } from '../exercises/framework/session';
import { usePlacementStore } from '../state/placementStore';
import { useProgressStore } from '../state/progressStore';
import { Button } from '../ui/components/Button';
import { DrillRunner } from '../ui/components/Drill/DrillRunner';
import { MODE_INFO } from '../ui/components/Drill/modes';
import {
  placedKeys,
  placementPlan,
  placementProgress,
} from '../ui/components/Placement/placementPlan';
import styles from './Page.module.css';

type Phase =
  | { kind: 'intro' }
  | { kind: 'running'; answers: boolean[]; seed: number }
  | { kind: 'saving' }
  | { kind: 'done'; placed: string[]; stoppedAt: number | null; seeded: number; error: boolean };

function chapterTitle(n: number): string {
  const c = chapterByNumber(n);
  return `Chapter ${String(n)}${c ? `: ${c.title}` : ''}`;
}

export function PlacementPage() {
  const plan = useMemo(() => placementPlan(LESSONS, DRILLS), []);
  const loaded = useProgressStore((s) => s.loaded);
  const recordPlacement = useProgressStore((s) => s.recordPlacement);
  const record = usePlacementStore((s) => s.record);
  const last = usePlacementStore((s) => s.last);
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const questionCount = plan.reduce(
    (n, c) => n + c.lessons.reduce((m, l) => m + l.questions.length, 0),
    0,
  );

  const finish = (placed: string[], stoppedAt: number | null) => {
    setPhase({ kind: 'saving' });
    record({ at: Date.now(), placed, stoppedAt });
    recordPlacement(placedKeys(plan, placed)).then(
      (seeded) => {
        setPhase({ kind: 'done', placed, stoppedAt, seeded, error: false });
      },
      () => {
        setPhase({ kind: 'done', placed, stoppedAt, seeded: 0, error: true });
      },
    );
  };

  const answer = (answers: boolean[], right: boolean) => {
    const next = [...answers, right];
    const progress = placementProgress(plan, next);
    if (progress.kind === 'done') finish(progress.placed, progress.stoppedAt);
    else setPhase({ kind: 'running', answers: next, seed: randomSeed() });
  };

  if (!loaded) return <p>Loading your progress…</p>;

  if (phase.kind === 'intro') {
    return (
      <>
        <h1>Placement test</h1>
        <p className={styles.lead}>
          Already know some theory? Answer a few questions per lesson, in course order, and skip the
          lessons you pass. It’s optional and takes about 10–15 minutes; you can stop at any point.
        </p>
        <section className={styles.card}>
          <h2>How it works</h2>
          <ul className={styles.list}>
            <li>
              Up to two questions per lesson, usually one to read and one to hear (one for the
              rhythm lessons of chapter 4). Get them right to pass the lesson. If you don’t know,
              skip: a wrong guess only costs that lesson.
            </li>
            <li>
              The test stops after the first chapter where you pass fewer than half the lessons
              (chapters 1–8 so far, {questionCount} questions at most).
            </li>
            <li>
              Lessons you pass show as <strong>Placed out</strong> on the course map. Their drills
              join your reviews with long gaps (about three weeks), for light review.
            </li>
            <li>
              Your answers aren’t graded as practice, and nothing you’ve already done changes.
            </li>
          </ul>
          {last && (
            <p className={styles.muted}>
              You took it on {new Date(last.at).toLocaleDateString()} and placed out of{' '}
              {last.placed.length} lesson{last.placed.length === 1 ? '' : 's'}. Taking it again only
              adds lessons.
            </p>
          )}
          <div className={styles.row}>
            <Button
              variant="primary"
              onClick={() => {
                setPhase({ kind: 'running', answers: [], seed: randomSeed() });
              }}
            >
              Start the test
            </Button>
            <Link to="/course">Back to the course</Link>
          </div>
        </section>
      </>
    );
  }

  if (phase.kind === 'running') {
    const progress = placementProgress(plan, phase.answers);
    if (progress.kind === 'done') return null;
    const { question } = progress;
    const drill = drillById(question.drillId);
    const lesson = lessonById(question.lessonId);
    if (!drill) return <p>Missing drill {question.drillId}.</p>;
    return (
      <>
        <h1>Placement test</h1>
        <p className={styles.muted}>
          {chapterTitle(progress.chapter)} ({progress.chapterNumber} of {progress.chapterCount}) ·{' '}
          {lesson?.title ?? question.lessonId} · {MODE_INFO[question.mode].name} · placed out of{' '}
          {progress.placed.length} so far
        </p>
        <DrillRunner
          key={phase.answers.length}
          plan={{
            drill,
            tier: question.tier,
            mode: question.mode,
            length: 1,
            seed: phase.seed,
          }}
          onFinish={(state: SessionState) => {
            answer(phase.answers, state.records[0]?.result.correct ?? false);
          }}
        />
        <div className={styles.row}>
          <Button
            onClick={() => {
              answer(phase.answers, false);
            }}
          >
            I don’t know this
          </Button>
          <Button
            onClick={() => {
              finish(progress.placed, progress.chapter);
            }}
          >
            Stop and see my results
          </Button>
        </div>
      </>
    );
  }

  if (phase.kind === 'saving') return <p>Saving your results…</p>;

  const placedSet = new Set(phase.placed);
  const firstToLearn = LESSONS.find((l) => !placedSet.has(l.id));
  const byChapter = plan
    .map((c) => ({
      chapter: c.chapter,
      lessons: c.lessons.map((l) => l.lesson).filter((l) => placedSet.has(l.id)),
    }))
    .filter((c) => c.lessons.length > 0);
  return (
    <>
      <h1>Placement test: results</h1>
      <p className={styles.lead}>
        {phase.placed.length === 0
          ? 'No lessons placed out this time: the course starts from the beginning.'
          : `You placed out of ${String(phase.placed.length)} lesson${phase.placed.length === 1 ? '' : 's'}.`}{' '}
        {phase.stoppedAt !== null
          ? `The test stopped in ${chapterTitle(phase.stoppedAt)}.`
          : 'You went through every chapter.'}
      </p>
      {phase.error && (
        <p role="alert">
          Couldn’t add the placed drills to your reviews. The lessons are marked placed out; take
          the test again to retry.
        </p>
      )}
      {byChapter.length > 0 && (
        <section className={styles.card} aria-labelledby="placed-h">
          <h2 id="placed-h">Placed out</h2>
          {byChapter.map((c) => (
            <div key={c.chapter}>
              <h3>{chapterTitle(c.chapter)}</h3>
              <ul className={styles.list}>
                {c.lessons.map((l) => (
                  <li key={l.id}>
                    <Link to={`/course/${l.id}`}>{l.title}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {phase.seeded > 0 && (
            <p className={styles.muted}>
              {phase.seeded} drill level{phase.seeded === 1 ? '' : 's'} added to your reviews, next
              due in about three weeks.
            </p>
          )}
        </section>
      )}
      <p>
        {firstToLearn ? (
          <>
            Start with <Link to={`/course/${firstToLearn.id}`}>{firstToLearn.title}</Link> ·{' '}
          </>
        ) : null}
        <Link to="/course">See the course</Link>
      </p>
    </>
  );
}
