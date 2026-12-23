import { parseRhythm, parseTimeSignature, WHOLE } from './rhythm';
import { RHYTHM_MIDI, rhythmPlayback } from './rhythmPlayback';

describe('rhythmPlayback', () => {
  it('counts in a bar, then plays the notes with a click on every beat', () => {
    const p = rhythmPlayback(parseRhythm('q q h'), parseTimeSignature('4/4'), 120);
    expect(p.offset).toBe(2);
    expect(p.seconds).toBe(4);
    expect(p.notes).toEqual([
      { midis: [RHYTHM_MIDI], start: 2, length: 0.5 },
      { midis: [RHYTHM_MIDI], start: 2.5, length: 0.5 },
      { midis: [RHYTHM_MIDI], start: 3, length: 1 },
    ]);
    expect(p.clicks.map((c) => c.level)).toEqual([
      'bar',
      'beat',
      'beat',
      'beat',
      'bar',
      'beat',
      'beat',
      'beat',
    ]);
  });

  it('clicks the dotted-quarter beat in 6/8, and can play pitches without clicks', () => {
    const p = rhythmPlayback(parseRhythm('q. q.'), parseTimeSignature('6/8'), 60, {
      pitches: [[60], [62]],
      countIn: false,
      clicks: false,
    });
    expect(p.notes.map((n) => [n.midis, n.start])).toEqual([
      [[60], 0],
      [[62], 1],
    ]);
    expect(p.clicks).toEqual([]);
    const counted = rhythmPlayback(parseRhythm('q. q.'), parseTimeSignature('6/8'), 60, {
      clicks: false,
    });
    expect(counted.clicks.map((c) => c.at)).toEqual([0, 1]);
  });

  it('counts on into the pickup’s bar, so the first full bar starts on a bar click', () => {
    const p = rhythmPlayback(parseRhythm('q q q q h'), parseTimeSignature('3/4'), 60, {
      pickup: WHOLE / 4,
    });
    expect(p.offset).toBe(5);
    expect(p.notes.map((n) => n.start)).toEqual([5, 6, 7, 8, 9]);
    expect(p.clicks.filter((c) => c.level === 'bar').map((c) => c.at)).toEqual([0, 3, 6, 9]);
    const silent = rhythmPlayback(parseRhythm('q h.'), parseTimeSignature('3/4'), 60, {
      pickup: WHOLE / 4,
      clicks: false,
    });
    expect(silent.clicks).toHaveLength(5);
  });

  it('clicks the groups of an uneven bar', () => {
    const p = rhythmPlayback(parseRhythm('q. q'), parseTimeSignature('5/8:3+2'), 60, {
      countIn: false,
    });
    expect(p.clicks.map((c) => c.level)).toEqual([
      'bar',
      'division',
      'division',
      'beat',
      'division',
    ]);
  });

  it('accents some notes, and softens the rest', () => {
    const p = rhythmPlayback(parseRhythm('q q q'), parseTimeSignature('3/4'), 60, { accents: [1] });
    const [a = 0, b = 0, c = 0] = p.notes.map((n) => n.velocity);
    expect(b).toBeGreaterThan(a);
    expect(a).toBe(c);
  });

  it('swings the eighths, and leaves the beats alone', () => {
    const p = rhythmPlayback(parseRhythm('8 8 q 8 8'), parseTimeSignature('4/4'), 60, {
      countIn: false,
      swing: true,
    });
    const starts = [0, 2 / 3, 1, 2, 2 + 2 / 3];
    p.notes.forEach((n, i) => {
      expect(n.start).toBeCloseTo(starts[i] ?? NaN);
      expect(n.start + n.length).toBeCloseTo([...starts, 3][i + 1] ?? NaN);
    });
  });
});
