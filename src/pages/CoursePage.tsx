import styles from './Page.module.css';

const BOOK_URL = 'https://musictheory.pugetsound.edu/mt21c/MusicTheory.html';

export function CoursePage() {
  return (
    <>
      <h1>Course</h1>
      <p className={styles.lead}>
        The course follows <em>Music Theory for the 21st-Century Classroom</em> by Robert
        Hutchinson.
      </p>
      <section className={styles.card}>
        <p>
          The course map, lessons and drills are coming soon (milestones 2–4). Meanwhile, read the
          book online:{' '}
          <a href={BOOK_URL} target="_blank" rel="noreferrer">
            musictheory.pugetsound.edu
          </a>
          .
        </p>
      </section>
    </>
  );
}
