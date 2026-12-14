/**
 * Practice today (PLAN §6) and Review due: a short list of blocks, each one drill tier in one mode,
 * run one after another by BlockSession. `?only=review` runs just the due reviews. Each block is saved as
 * soon as it ends, so stopping halfway keeps what was done.
 *
 * Practice today mixes due reviews, weak spots and new material (srs/practice.ts). A weak-spot block is
 * a targeted drill (narrowed to the confused pair) and practice-only: saved without an SRS grade.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DRILLS } from '../exercises/drills';
import { buildPractice, type PracticeBlock, reviewQueue, weakBlocks } from '../srs/practice';
import { useProgressStore } from '../state/progressStore';
import { useSettingsStore } from '../state/settingsStore';
import { Button } from '../ui/components/Button';
import { BlockSession } from '../ui/components/Practice/BlockSession';
import { blockTitle } from '../ui/components/Practice/blockTitle';
import { useNow } from '../ui/useNow';
import { useWeakSpots } from '../ui/useWeakSpots';
import styles from './Page.module.css';

const DRILL_INFO = DRILLS.map((d) => ({
  id: d.id,
  modes: d.modes,
  tierCount: d.tiers.length,
  chapter: d.chapter,
}));
const MINUTES = [5, 10, 15, 20, 30];

const REASONS: Record<PracticeBlock['reason'], string> = {
  review: 'review',
  weak: 'weak spot',
  new: 'new',
};

export function PracticePage() {
  const [search] = useSearchParams();
  const reviewOnly = search.get('only') === 'review';
  const loaded = useProgressStore((s) => s.loaded);
  const items = useProgressStore((s) => s.items);
  const spots = useWeakSpots();
  const minutes = useSettingsStore((s) => s.practiceMinutes);
  const setSettings = useSettingsStore((s) => s.set);
  // The plan is fixed once practice starts, so finishing blocks doesn't reshuffle what's left.
  const [frozen, setFrozen] = useState<PracticeBlock[] | null>(null);
  const now = useNow();
  const live = useMemo(
    () =>
      reviewOnly
        ? reviewQueue(items.values(), now)
        : buildPractice({
            drills: DRILL_INFO,
            items,
            now,
            minutes,
            weak: weakBlocks(spots, DRILL_INFO),
          }),
    [reviewOnly, items, minutes, now, spots],
  );
  const blocks = frozen ?? live;
  const heading = reviewOnly ? 'Review due' : 'Practice today';

  if (!loaded) return <p>Loading your progress…</p>;

  if (!frozen) {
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
              {reviewOnly ? '' : ': reviews that are due, weak spots and new material'}.
            </p>
            <ol className={styles.list} aria-label="Blocks">
              {blocks.map((b) => (
                <li key={`${b.drillId}/${String(b.tier)}/${b.mode}/${b.focus ?? ''}`}>
                  {blockTitle(b)} <span className={styles.muted}>({REASONS[b.reason]})</span>
                </li>
              ))}
            </ol>
            <Button
              variant="primary"
              onClick={() => {
                setFrozen(blocks);
              }}
            >
              Start
            </Button>
          </section>
        )}
      </>
    );
  }

  return <BlockSession heading={heading} blocks={frozen} title={blockTitle} />;
}
