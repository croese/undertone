// Every rhythm written out in a lesson: its bars add up, and the counts under it say where each note falls.
import { readdirSync, readFileSync } from 'node:fs';
import {
  barTicks,
  beatTicksOf,
  eventsTicks,
  groupStarts,
  meterOf,
  notationIssues,
  onsets,
  parseRhythm,
  parseTimeSignature,
  pickupStart,
  type RhythmEvent,
  type TimeSignature,
} from '../engine/rhythm';

const DIR = 'src/content/lessons';
const examples = readdirSync(DIR, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.mdx'))
  .flatMap((file) =>
    [...readFileSync(`${DIR}/${file}`, 'utf8').matchAll(/<RhythmExample\s([^]*?)\/>/g)].map((m) => {
      const props = Object.fromEntries(
        [...(m[1] ?? '').matchAll(/(\w+)="([^"]*)"/g)].map(([, k = '', v = '']) => [k, v]),
      );
      return { file, wrong: (m[1] ?? '').includes('play={false}'), ...props } as {
        file: string;
        wrong: boolean;
        rhythm: string;
        time: string;
        pickup?: string;
        labels?: string;
        notes?: string;
      };
    }),
  );

/** How a note is counted: "2", "+", "la"… Null inside a tuplet that isn't a triplet or duplet of one beat. */
function countAt(tick: number, ts: TimeSignature): string | null {
  const inBar = tick % barTicks(ts);
  const groups = groupStarts(ts);
  // The beats of 5/8 are its groups; those of 5/4, the quarters.
  const uneven = groups && ts.unit >= 8;
  const beats = uneven ? groups : null;
  const n = beats
    ? beats.filter((s) => s <= inBar).length - 1
    : Math.floor(inBar / beatTicksOf(ts));
  const start = beats?.[n] ?? n * beatTicksOf(ts);
  const length = beats ? (beats[n + 1] ?? barTicks(ts)) - start : beatTicksOf(ts);
  const part = (inBar - start) / length;
  if (part === 0) return String(n + 1);
  const three = uneven ? ts.groups?.[n] === 3 : meterOf(ts)?.kind === 'compound';
  const names: [number, string][] = three
    ? [
        [1 / 3, 'la'],
        [2 / 3, 'li'],
        [1 / 6, 'ta'],
        [1 / 2, 'ta'],
        [5 / 6, 'ta'],
      ]
    : [
        [1 / 4, 'e'],
        [1 / 2, '+'],
        [3 / 4, 'a'],
      ];
  // Tuplets borrow the other meter's counts.
  names.push(
    ...(three
      ? [[1 / 2, '+'] as [number, string]]
      : [[1 / 3, 'la'] as [number, string], [2 / 3, 'li'] as [number, string]]),
  );
  return (
    names
      .filter(([at]) => Math.abs(at - part) < 1e-9)
      .map(([, name]) => name)
      .join('/') || null
  );
}

const held = (events: readonly RhythmEvent[], i: number) =>
  events[i]?.rest === true || events[i - 1]?.tie === true;

describe('rhythms in lessons', () => {
  it('finds them', () => {
    expect(examples.length).toBeGreaterThan(50);
  });

  it.each(examples.map((e) => [`${e.file}: ${e.rhythm}`, e] as const))('%s', (_, e) => {
    const events = parseRhythm(e.rhythm);
    const ts = parseTimeSignature(e.time);
    const pickup = e.pickup ? eventsTicks(parseRhythm(e.pickup)) : 0;
    const from = pickupStart(ts, pickup);
    if (e.notes) expect(e.notes.split(' ')).toHaveLength(events.length);
    // Whole bars; with a pickup, the last bar may be short by as much.
    const rest = (eventsTicks(events, ts) - pickup) % barTicks(ts);
    expect([0, barTicks(ts) - pickup]).toContain(rest);
    if (!e.wrong && !e.pickup) expect(notationIssues(events, ts)).toEqual([]);
    if (!e.labels) return;
    const labels = e.labels.split('|');
    expect(labels).toHaveLength(events.length);
    // Chord members (ch. 6), not counts.
    if (labels.includes('root')) return;
    onsets(events, ts, from).forEach((tick, i) => {
      const label = labels[i] ?? '';
      if (label === '') return;
      // A beat that isn't played, only held or silent, is in brackets.
      const text = held(events, i) ? /^\((.+)\)$/.exec(label)?.[1] : label;
      expect(countAt(tick, ts)?.split('/'), `note ${String(i + 1)} is labelled ${label}`).toContain(
        text,
      );
    });
  });
});
