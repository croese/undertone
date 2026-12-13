import { Link } from 'react-router';
import { dueItems } from '../srs/practice';
import { useProgressStore } from '../state/progressStore';
import { formatDue } from '../ui/components/Drill/formatDue';
import { useNow } from '../ui/useNow';
import styles from './Page.module.css';

export function HomePage() {
  const loaded = useProgressStore((s) => s.loaded);
  const items = useProgressStore((s) => s.items);
  const now = useNow();
  const due = dueItems(items.values(), now).length;
  const nextDue = Math.min(...[...items.values()].map((i) => i.card.due));

  return (
    <>
      <h1>Welcome to Undertone</h1>
      <p className={styles.lead}>
        Learn music theory by reading, writing, hearing and playing it, with a MIDI keyboard or
        without one.
      </p>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Practice today</h2>
          <p>
            A short mixed session: reviews that are due, then something new, across reading,
            writing, hearing and playing.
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
          <h2>Drills</h2>
          <p>
            Pick one topic and mode yourself: intervals so far (chapter 5), with more chapters to
            come.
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
