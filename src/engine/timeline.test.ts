import { describe, expect, it } from 'vitest';
import {
  barOf,
  barsText,
  beatAt,
  nowPlaying,
  sequence,
  sliceTimeline,
  spanAt,
  type Timeline,
} from './timeline';

const t: Timeline = {
  rows: [
    {
      name: 'Sections',
      spans: sequence([
        ['A', 32],
        ['A', 32],
        ['B', 32],
        ['A', 32],
      ]),
    },
  ],
  length: 128,
  beatsPerBar: 4,
  secondsPerBeat: 0.5,
};

describe('timeline', () => {
  it('says what plays now from the first row, or from each overlapping row (nowRows)', () => {
    expect(nowPlaying(t, 40)).toEqual(['A']);
    expect(nowPlaying(t, null)).toEqual([]);
    const overlap: Timeline = {
      ...t,
      nowRows: 2,
      rows: [
        { name: 'Phrase 1', spans: [{ start: 0, end: 16, label: 'a', detail: 'Phrase 1' }] },
        { name: 'Phrase 2', spans: [{ start: 12, end: 28, label: 'b', detail: 'Phrase 2' }] },
        { name: 'Cadences', spans: [{ start: 12, end: 16, label: 'HC' }] },
      ],
    };
    expect(nowPlaying(overlap, 13)).toEqual(['Phrase 1', 'Phrase 2']);
    expect(nowPlaying(overlap, 20)).toEqual(['Phrase 2']);
  });

  it('lays spans end to end, with gaps for null labels', () => {
    expect(
      sequence([
        ['Intro', 4],
        [null, 2],
        ['Verse', 8, 'bars 2–3'],
      ]),
    ).toEqual([
      { start: 0, end: 4, label: 'Intro' },
      { start: 6, end: 14, label: 'Verse', detail: 'bars 2–3' },
    ]);
  });

  it('turns elapsed seconds into a beat, and nothing outside the piece', () => {
    expect(beatAt(t, 0)).toBe(0);
    expect(beatAt(t, 17)).toBe(34);
    expect(beatAt(t, -0.1)).toBeNull();
    expect(beatAt(t, 64)).toBeNull();
  });

  it('finds the span sounding at a beat', () => {
    const [row] = t.rows;
    if (!row) throw new Error('no row');
    expect(spanAt(row, 0)).toBe(0);
    expect(spanAt(row, 31.99)).toBe(0);
    expect(spanAt(row, 32)).toBe(1);
    expect(spanAt(row, 127)).toBe(3);
    expect(spanAt(row, 128)).toBe(-1);
    expect(
      spanAt(
        {
          name: 'x',
          spans: sequence([
            [null, 4],
            ['b', 4],
          ]),
        },
        2,
      ),
    ).toBe(-1);
  });

  it('names bars from 1', () => {
    expect(barOf(t, 0)).toBe(1);
    expect(barOf(t, 33)).toBe(9);
    expect(barsText(t, { start: 0, end: 32 })).toBe('bars 1–8');
    expect(barsText(t, { start: 32, end: 36 })).toBe('bar 9');
  });

  it('cuts out a stretch, starting it at 0', () => {
    const s = sliceTimeline(t, 64, 96);
    expect(s.length).toBe(32);
    expect(s.rows[0]?.spans).toEqual([{ start: 0, end: 32, label: 'B' }]);
  });
});
