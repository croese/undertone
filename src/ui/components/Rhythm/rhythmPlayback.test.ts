import { parseRhythm, parseTimeSignature } from '../../../engine/rhythm';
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
});
