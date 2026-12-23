/**
 * How a conductor's right hand beats two, three and four, as the conductor sees it. Each beat is a point near the bottom
 * line, where the hand bounces; the dashed stroke is the last beat's way back up to the top.
 */
import { useId } from 'react';
import styles from './Lesson.module.css';

interface Pattern {
  name: string;
  /** For screen readers. */
  words: string;
  /** The stroke into each beat, then the stroke back up. */
  strokes: string[];
  /** Where each beat's number goes. */
  numbers: [number, number][];
}

const PATTERNS: Pattern[] = [
  {
    name: 'Two',
    words: 'Two beats: down, then up.',
    strokes: ['M60 14 V104', 'M60 104 Q74 60 92 100', 'M92 100 Q100 40 68 16'],
    numbers: [
      [48, 124],
      [100, 122],
    ],
  },
  {
    name: 'Three',
    words: 'Three beats: down, out to the right, then up.',
    strokes: [
      'M50 14 V104',
      'M50 104 Q76 52 106 100',
      'M106 100 Q96 62 78 100',
      'M78 100 Q76 40 57 18',
    ],
    numbers: [
      [40, 124],
      [114, 122],
      [78, 122],
    ],
  },
  {
    name: 'Four',
    words: 'Four beats: down, in to the left, out to the right, then up.',
    strokes: [
      'M60 14 V104',
      'M60 104 Q40 62 16 100',
      'M16 100 Q64 34 112 100',
      'M112 100 Q104 66 88 100',
      'M88 100 Q88 40 67 18',
    ],
    numbers: [
      [60, 126],
      [12, 122],
      [118, 122],
      [88, 122],
    ],
  },
];

export function ConductingPatterns({ caption }: { caption: string }) {
  const arrow = useId();
  return (
    <figure className={styles.example}>
      <div className={styles.widgetRow}>
        {PATTERNS.map((p) => (
          <div key={p.name} className={styles.conducting}>
            <svg viewBox="0 0 130 132" role="img" aria-label={p.words}>
              <defs>
                <marker
                  id={`${arrow}${p.name}`}
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M0 0 L8 4 L0 8 z" fill="currentColor" />
                </marker>
              </defs>
              {p.strokes.map((d, i) => (
                <path
                  key={d}
                  d={d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray={i === p.strokes.length - 1 ? '4 4' : undefined}
                  markerEnd={`url(#${arrow}${p.name})`}
                />
              ))}
              {p.numbers.map(([x, y], i) => (
                <text key={i} x={x} y={y} textAnchor="middle" className={styles.beatNumber}>
                  {i + 1}
                </text>
              ))}
            </svg>
            <p className={styles.caption}>{p.name}</p>
          </div>
        ))}
      </div>
      <figcaption className={styles.caption}>{caption}</figcaption>
    </figure>
  );
}
