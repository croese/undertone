/**
 * The twelve pitch classes as a clock face, 0 (C) at the top (book §33.1, M9c). Pressing an hour puts it in the set or
 * takes it out. The set is drawn as a shape, so transposing turns the shape and inverting flips it; `second` draws
 * another set over it, dashed. As in CircleOfFifths, the hours are HTML buttons, for the keyboard and screen readers.
 */
import { pcLabel, toPcSet } from '../../../engine/setTheory';
import styles from './SetTheory.module.css';

const RADIUS = 41;
const at = (pc: number, radius = RADIUS) => {
  const angle = (pc / 12) * 2 * Math.PI;
  return { x: 50 + radius * Math.sin(angle), y: 50 - radius * Math.cos(angle) };
};
/** From hour to hour, stopping short of the buttons' centres. */
const shape = (pcs: readonly number[]) =>
  toPcSet(pcs)
    .map((pc) => at(pc, RADIUS - 8))
    .map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');

export function PitchClassClock({
  pcs,
  second = [],
  onToggle,
}: {
  pcs: readonly number[];
  second?: readonly number[];
  onToggle: (pc: number) => void;
}) {
  return (
    <div className={styles.clock} role="group" aria-label="Pitch-class clock">
      <svg className={styles.lines} viewBox="0 0 100 100" aria-hidden="true">
        <circle className={styles.face} cx="50" cy="50" r={RADIUS} />
        {pcs.length > 1 && <polygon className={styles.set} points={shape(pcs)} />}
        {second.length > 1 && <polygon className={styles.second} points={shape(second)} />}
      </svg>
      {Array.from({ length: 12 }, (_, pc) => {
        const { x, y } = at(pc);
        return (
          <button
            key={pc}
            type="button"
            className={styles.hour}
            style={{ left: `${String(x)}%`, top: `${String(y)}%` }}
            aria-pressed={pcs.includes(pc)}
            aria-label={`${String(pc)}, ${pcLabel(pc)}${second.includes(pc) ? ', in the second set' : ''}`}
            data-second={second.includes(pc)}
            onClick={() => {
              onToggle(pc);
            }}
          >
            {pc}
            <small>{pcLabel(pc)}</small>
          </button>
        );
      })}
    </div>
  );
}
