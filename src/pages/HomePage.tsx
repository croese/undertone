import { Link } from 'react-router';
import styles from './Page.module.css';

export function HomePage() {
  return (
    <>
      <h1>Welcome to Undertone</h1>
      <p className={styles.lead}>
        Learn music theory by reading, writing, hearing and playing it, with a MIDI keyboard or
        without one.
      </p>
      <section className={styles.card}>
        <h2>Try it now (milestone 0)</h2>
        <ul className={styles.list}>
          <li>
            Play the piano at the bottom of the page: click or tap keys, or use your computer
            keyboard (<kbd>A</kbd> is middle C; <kbd>Z</kbd>/<kbd>X</kbd> change octave).
          </li>
          <li>
            Plug in a MIDI keyboard (Chrome or Edge): the keys light up as you play. Pick a device
            in <Link to="/settings">Settings</Link>.
          </li>
          <li>
            No MIDI keyboard? Turn on <strong>Latch</strong> to build a chord one click (or computer
            key) at a time, then press <kbd>Enter</kbd>. With a MIDI keyboard, just hold the chord;
            latch doesn’t affect it.
          </li>
          <li>
            Watch chords and melodies being captured in the <Link to="/sandbox">Sandbox</Link>.
          </li>
        </ul>
      </section>
      <p className={styles.muted}>
        Lessons, drills and practice sessions arrive in later milestones. See the{' '}
        <Link to="/course">Course</Link> page.
      </p>
    </>
  );
}
