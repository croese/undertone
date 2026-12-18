/**
 * A pattern's parts as rows of sixteenth steps (M8c, book ch. 14): a row a part, a cell a step, filled where the
 * part strikes; a two-bar pattern has a block of rows a bar, one under the other, so both bars fit. While it plays, the step sounding is marked in every row (the pattern repeats, so the step is
 * the beat's place in the cycle). A table for screen readers: each row's header names the part, each cell says
 * its count ("1", "e", "&", "a") and whether the part plays there.
 */
import type { StepGrid as Grid } from '../../../engine/texture';
import styles from './StepGrid.module.css';
import { stepCount, SUBDIVISIONS } from './stepCount';

export function StepGrid({
  grid,
  beat,
  label,
}: {
  grid: Grid;
  /** The beat sounding now (quarter notes from the start), or null. */
  beat: number | null;
  label: string;
}) {
  const now = beat === null ? -1 : Math.floor(beat * 4 + 1e-6) % grid.steps;
  const bars = Array.from({ length: Math.ceil(grid.steps / 16) }, (_, b) => b);
  const bar = (b: number) => Array.from({ length: 16 }, (_, i) => b * 16 + i);
  return (
    <div className={styles.wrap}>
      <table className={styles.grid} aria-label={label}>
        {bars.map((b) => (
          <tbody key={b} className={b > 0 ? styles.next : ''}>
            <tr>
              {bars.length > 1 ? (
                <th scope="rowgroup" className={styles.name}>
                  {`Bar ${String(b + 1)}`}
                </th>
              ) : (
                <td />
              )}
              {bar(b).map((s) => (
                <th
                  key={s}
                  scope="col"
                  className={`${styles.count} ${s % 4 === 0 ? styles.beat : ''}`}
                  aria-label={stepCount(s, grid.steps)}
                >
                  {s % 4 === 0 ? String(Math.floor((s % 16) / 4) + 1) : (SUBDIVISIONS[s % 4] ?? '')}
                </th>
              ))}
            </tr>
            {grid.rows.map((row) => (
              <tr key={row.name}>
                <th scope="row" className={styles.name}>
                  {row.name}
                </th>
                {bar(b).map((s) => {
                  const on = row.onsets.includes(s);
                  return (
                    <td
                      key={s}
                      className={[
                        styles.cell,
                        on ? styles.on : '',
                        s === now ? styles.now : '',
                        s % 4 === 0 ? styles.beat : '',
                      ].join(' ')}
                      aria-label={`${stepCount(s, grid.steps)}: ${on ? 'plays' : 'rest'}`}
                      aria-current={s === now ? 'true' : undefined}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
