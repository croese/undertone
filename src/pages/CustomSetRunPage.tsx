/**
 * Run a custom practice set (M4b): its blocks, then one after another like Practice today (BlockSession).
 * Each block grades its own SRS item, so a set counts towards reviews and mastery.
 */
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { DRILLS } from '../exercises/drills';
import type { PracticeBlock } from '../srs/practice';
import { useCustomSetStore } from '../state/customSetStore';
import { useProgressStore } from '../state/progressStore';
import { Button } from '../ui/components/Button';
import { blocksOf } from '../ui/components/CustomSets/customSetFile';
import { BlockSession } from '../ui/components/Practice/BlockSession';
import { blockTitle } from '../ui/components/Practice/blockTitle';
import styles from './Page.module.css';

export function CustomSetRunPage() {
  const { id = '' } = useParams();
  const loaded = useCustomSetStore((s) => s.loaded);
  const progressLoaded = useProgressStore((s) => s.loaded);
  const set = useCustomSetStore((s) => s.sets.find((x) => x.id === id));
  const [running, setRunning] = useState<PracticeBlock[] | null>(null);

  if (!loaded || !progressLoaded) return <p>Loading…</p>;
  if (!set) {
    return (
      <>
        <h1>Set not found</h1>
        <p>
          There’s no set with that id here. <Link to="/sets">See your sets</Link>.
        </p>
      </>
    );
  }

  if (running) {
    return (
      <BlockSession
        heading={set.name}
        blocks={running}
        title={blockTitle}
        after={
          <>
            <Link to="/sets">Your sets</Link> · <Link to="/">Back to Home</Link>
          </>
        }
      />
    );
  }

  const blocks = blocksOf(set, DRILLS);
  const missing = set.entries.length - blocks.length;
  return (
    <>
      <p className={styles.muted}>
        <Link to="/sets">Custom sets</Link>
      </p>
      <h1>{set.name}</h1>
      <section className={styles.card}>
        <p>
          {blocks.length} block{blocks.length === 1 ? '' : 's'} of {set.questions} questions.
        </p>
        <ol className={styles.list} aria-label="Blocks">
          {blocks.map((b) => (
            <li key={`${b.drillId}/${String(b.tier)}/${b.mode}`}>{blockTitle(b)}</li>
          ))}
        </ol>
        {missing > 0 && (
          <p className={styles.muted}>
            {missing} block{missing === 1 ? ' is' : 's are'} left out: this version of the app
            doesn’t have {missing === 1 ? 'that drill' : 'those drills'}.
          </p>
        )}
        <div className={styles.row}>
          <Button
            variant="primary"
            disabled={blocks.length === 0}
            onClick={() => {
              setRunning(blocks);
            }}
          >
            Start
          </Button>
          <Link to={`/sets/${set.id}/edit`}>Edit</Link>
        </div>
      </section>
    </>
  );
}
