import { Link } from 'react-router';
import { dueItems } from '../srs/practice';
import { usePlacementStore } from '../state/placementStore';
import { useProgressStore } from '../state/progressStore';
import { BackupReminder } from '../ui/components/Backup/BackupReminder';
import { formatDue } from '../ui/components/Drill/formatDue';
import { pairLabel, topicLabel } from '../ui/components/WeakSpots/weakSpotText';
import { useNow } from '../ui/useNow';
import { useWeakSpots } from '../ui/useWeakSpots';
import styles from './Page.module.css';

export function HomePage() {
  const loaded = useProgressStore((s) => s.loaded);
  const items = useProgressStore((s) => s.items);
  const now = useNow();
  const due = dueItems(items.values(), now).length;
  const nextDue = Math.min(...[...items.values()].map((i) => i.card.due));
  const weak = useWeakSpots();
  const lessonRecords = useProgressStore((s) => s.lessonRecords);
  const placementTaken = usePlacementStore((s) => s.last !== null);
  const fresh = loaded && items.size === 0 && lessonRecords.length === 0 && !placementTaken;

  return (
    <>
      <h1>Welcome to Undertone</h1>
      <p className={styles.lead}>
        Learn music theory by reading, writing, hearing and playing it, with a MIDI keyboard or
        without one.
      </p>
      <BackupReminder />
      {fresh && (
        <section className={styles.card} aria-labelledby="start-h">
          <h2 id="start-h">New here?</h2>
          <p>
            Start the <Link to="/course">course</Link> from the beginning, or, if you already know
            some theory, take the optional placement test to skip what you know.
          </p>
          <Link className={styles.cta} to="/placement">
            Take the placement test
          </Link>
        </section>
      )}
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Practice today</h2>
          <p>
            A short mixed session: reviews that are due, your weak spots and something new, across
            reading, writing, hearing and playing.
          </p>
          <Link className={styles.cta} to="/practice">
            Start practice
          </Link>
        </section>
        <section className={styles.card}>
          <h2>Review due</h2>
          {!loaded ? (
            <p className={styles.muted}>Loading…</p>
          ) : due > 0 ? (
            <>
              <p data-testid="due-count">
                {due} drill{due === 1 ? '' : 's'} due for review.
              </p>
              <Link className={styles.cta} to="/practice?only=review">
                Review now
              </Link>
            </>
          ) : (
            <p data-testid="due-count">
              Nothing due.
              {items.size > 0 && ` Next review ${formatDue(nextDue, now)}.`}
            </p>
          )}
        </section>
        <section className={styles.card}>
          <h2>Weak spots</h2>
          {!loaded ? (
            <p className={styles.muted}>Loading…</p>
          ) : weak.length > 0 ? (
            <>
              <ul className={styles.list} data-testid="weak-spots">
                {weak.slice(0, 3).map((s) => (
                  <li key={s.key}>
                    <strong>{pairLabel(s)}</strong>{' '}
                    <span className={styles.muted}>({topicLabel(s.topic)})</span>
                  </li>
                ))}
              </ul>
              <p>
                <Link className={styles.cta} to="/weak-spots">
                  See weak spots
                </Link>
              </p>
            </>
          ) : (
            <p data-testid="weak-spots">
              None yet. Answers you mix up show up here, with drills to sort them out.
            </p>
          )}
        </section>
        <section className={styles.card}>
          <h2>Drills</h2>
          <p>
            Pick one topic and mode yourself: notes, scales, key signatures, rhythm, intervals,
            chords, Roman numerals and cadences so far (chapters 1–8).
          </p>
          <Link className={styles.cta} to="/drills">
            Browse drills
          </Link>
        </section>
      </div>
      <section className={styles.card}>
        <h2>Also try</h2>
        <ul className={styles.list}>
          <li>
            The <Link to="/sandbox">Sandbox</Link>: hold notes to see them named on a staff, with
            the chord, inversion and Roman numeral.
          </li>
          <li>
            Play the piano at the bottom of the page: click keys, or use your computer keyboard (
            <kbd>A</kbd> is middle C; <kbd>Z</kbd>/<kbd>X</kbd> change octave). With a MIDI keyboard
            (Chrome or Edge), pick it in <Link to="/settings">Settings</Link>.
          </li>
          <li>
            No MIDI keyboard? Turn on <strong>Latch</strong> to build a chord one click at a time,
            then press <kbd>Enter</kbd>.
          </li>
        </ul>
      </section>
    </>
  );
}
