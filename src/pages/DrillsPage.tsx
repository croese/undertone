/** All built-in drills, by chapter, with each mode's progress. */
import { Link } from 'react-router';
import { DRILLS } from '../exercises/drills';
import type { Drill } from '../exercises/framework/drill';
import { isDue, itemId } from '../srs/items';
import { useProgressStore } from '../state/progressStore';
import { MODE_INFO } from '../ui/components/Drill/modes';
import { useNow } from '../ui/useNow';
import styles from './Page.module.css';

export function DrillsPage() {
  const items = useProgressStore((s) => s.items);
  const now = useNow();
  const chapters = new Map<number, Drill[]>();
  for (const d of DRILLS) chapters.set(d.chapter, [...(chapters.get(d.chapter) ?? []), d]);

  return (
    <>
      <h1>Drills</h1>
      <p className={styles.lead}>
        Pick a drill, then a mode: <strong>Read</strong> (name what’s on the staff),{' '}
        <strong>Write</strong> (put it on the staff), <strong>Hear</strong> (name what you hear) or{' '}
        <strong>Play</strong> (play it on a keyboard). Each mode is scheduled for review on its own.
      </p>
      <p>
        Want your own mix? <Link to="/sets">Make a custom set</Link> from any drills, levels and
        modes.
      </p>
      {[...chapters].map(([chapter, drills]) => (
        <section key={chapter}>
          <h2>Chapter {chapter}</h2>
          <div className={styles.grid}>
            {drills.map((d) => (
              <article key={d.id} className={styles.card}>
                <h3>
                  <Link to={`/drills/${d.id}`}>{d.title}</Link>
                </h3>
                <p className={styles.muted}>{d.description}</p>
                <ul className={styles.list}>
                  {d.modes.map((mode) => {
                    const started = d.tiers
                      .map((_, tier) => items.get(itemId({ drillId: d.id, tier, mode })))
                      .filter((i) => i !== undefined);
                    const due = started.filter((i) => isDue(i, now)).length;
                    return (
                      <li key={mode}>
                        {MODE_INFO[mode].name}:{' '}
                        {started.length === 0
                          ? 'not started'
                          : `${started.length} of ${d.tiers.length} tiers started${due ? `, ${due} due` : ''}`}
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
