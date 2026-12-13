/**
 * Weak Spots (PLAN §6 "Mistake tracking", M3b): the confusions from recent mistakes, strongest first,
 * grouped by topic, each with a six-week trend and a targeted drill (just the two answers confused).
 * Targeted drills are practice-only; one at 90% or better clears the weak spot (srs/weakSpots.ts).
 */
import { Link } from 'react-router';
import { drillById } from '../exercises/drills';
import { HALF_LIFE_DAYS, HEAL_ACCURACY, type WeakSpot } from '../srs/weakSpots';
import { useProgressStore } from '../state/progressStore';
import { formatAgo } from '../ui/components/Drill/formatDue';
import { MODE_INFO } from '../ui/components/Drill/modes';
import { targetedDrillUrl } from '../ui/components/WeakSpots/targeted';
import { Trend } from '../ui/components/WeakSpots/Trend';
import { directionsText, pairLabel, topicLabel } from '../ui/components/WeakSpots/weakSpotText';
import spotStyles from '../ui/components/WeakSpots/WeakSpots.module.css';
import { useNow } from '../ui/useNow';
import { useWeakSpots } from '../ui/useWeakSpots';
import styles from './Page.module.css';

function groupByTopic(spots: readonly WeakSpot[]): [string, WeakSpot[]][] {
  const groups = new Map<string, WeakSpot[]>();
  for (const spot of spots) {
    const label = topicLabel(spot.topic);
    groups.set(label, [...(groups.get(label) ?? []), spot]);
  }
  return [...groups]; // in order of each topic's strongest spot
}

export function WeakSpotsPage() {
  const loaded = useProgressStore((s) => s.loaded);
  const spots = useWeakSpots();
  const now = useNow();

  return (
    <>
      <h1>Weak spots</h1>
      <p className={styles.lead}>
        Answers you’ve mixed up lately, strongest first. Each has a short targeted drill with just
        the two you confuse. It’s practice only: your review schedule doesn’t change.
      </p>
      <p className={styles.muted}>
        A weak spot clears after a targeted session at {Math.round(HEAL_ACCURACY * 100)}% or better,
        and fades on its own: a mistake counts half after {HALF_LIFE_DAYS} days. Practice today
        includes the strongest ones.
      </p>
      {!loaded ? (
        <p>Loading your progress…</p>
      ) : spots.length === 0 ? (
        <section className={styles.card}>
          <p data-testid="no-weak-spots">
            No weak spots right now. Mistakes you make in <Link to="/drills">drills</Link> and{' '}
            <Link to="/practice">practice</Link> show up here.
          </p>
        </section>
      ) : (
        groupByTopic(spots).map(([topic, list]) => (
          <section key={topic} className={styles.card} aria-label={topic}>
            <h2>{topic}</h2>
            <ul className={spotStyles.list}>
              {list.map((spot) => {
                const drill = drillById(spot.target.drillId);
                return (
                  <li key={spot.key} className={spotStyles.spot}>
                    <span>
                      <span className={spotStyles.pair}>{pairLabel(spot)}</span>
                      <span className={spotStyles.detail}>
                        {directionsText(spot)} · last {formatAgo(spot.lastSeen, now)}
                        {drill
                          ? ` · ${drill.title}, ${MODE_INFO[spot.target.mode].name.toLowerCase()}`
                          : ''}
                      </span>
                    </span>
                    <Trend counts={spot.trend} />
                    {drill ? (
                      <Link
                        className={styles.cta}
                        to={targetedDrillUrl(spot)}
                        aria-label={`Practise ${pairLabel(spot)}`}
                      >
                        Practise
                      </Link>
                    ) : (
                      <span />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
