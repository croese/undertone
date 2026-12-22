import { describeMarkings, parseMarkings, performMarkings, playingOrder } from './markings';
import { parseRhythm } from './rhythm';

const TICK = 0.5 / 960; // a quarter note is half a second
const perform = (rhythm: string, marks: string) => {
  const events = parseRhythm(rhythm);
  return performMarkings(
    events,
    events.map((_, i) => [60 + i]),
    parseMarkings(marks),
    TICK,
  );
};

describe('parseMarkings', () => {
  it('reads note signs, stretches, bar lines, the tempo and the octave clef', () => {
    expect(parseMarkings('tempo=Allegro_assai clef8 0:p 1:staccato 0-3:cresc 3:final')).toEqual({
      tempo: 'Allegro assai',
      clef8: true,
      dynamics: [{ at: 0, sign: 'p' }],
      signs: [{ at: 1, sign: 'staccato' }],
      bars: [{ at: 3, sign: 'final' }],
      spans: [{ from: 0, to: 3, sign: 'cresc' }],
    });
  });

  it('rejects what it does not know', () => {
    for (const bad of ['0:loud', 'p', '0-3:p', '0:cresc', '3-1:slur'])
      expect(() => parseMarkings(bad), bad).toThrow(`Unknown marking "${bad}"`);
  });

  it('describes them for screen readers, counting notes from 1', () => {
    expect(describeMarkings(parseMarkings('tempo=Largo clef8 3:repeat-end 0:mf 0-3:dim'))).toBe(
      'tempo: Largo; a small 8 under the clef; note 1: mf; note 4: end repeat sign after it; notes 1 to 4: diminuendo hairpin',
    );
  });
});

describe('playingOrder', () => {
  it('repeats from the start sign, or from the beginning without one', () => {
    expect(playingOrder(3, parseMarkings('1:repeat-end'))).toEqual([0, 1, 0, 1, 2]);
    expect(playingOrder(4, parseMarkings('1:repeat-start 2:repeat-end'))).toEqual([
      0, 1, 2, 1, 2, 3,
    ]);
  });

  it('plays the first ending once, then skips to the second', () => {
    const m = parseMarkings('0:repeat-start 2-2:ending1 2:repeat-end 3-3:ending2');
    expect(playingOrder(4, m)).toEqual([0, 1, 2, 0, 1, 3]);
  });
});

describe('performMarkings', () => {
  const velocities = (marks: string, rhythm = 'q q q q') =>
    perform(rhythm, marks).map((n) => n.velocity ?? 0);

  it('keeps a dynamic until the next one', () => {
    const [a, b, c, d] = velocities('0:p 2:f');
    expect(a).toBe(b);
    expect(c).toBe(d);
    expect(c).toBeGreaterThan(a as number);
  });

  it('plays a hairpin that starts where the one before it ends', () => {
    const swell = velocities('0:p 0-3:cresc 3:f 3-6:dim 6:p', 'q q q q q q q');
    expect(swell[0]).toBe(swell[6]);
    for (const i of [1, 2, 3]) expect(swell[i]).toBeGreaterThan(swell[i - 1] ?? NaN);
    for (const i of [4, 5, 6]) expect(swell[i]).toBeLessThan(swell[i - 1] ?? NaN);
    // The same without dynamics to aim for.
    const free = velocities('0-3:cresc 3-6:dim', 'q q q q q q q');
    expect(free[3]).toBeGreaterThan(free[0] ?? NaN);
    expect(free[6]).toBe(free[0]);
  });

  it('grows along a crescendo to the dynamic after it, and fades along a diminuendo', () => {
    const up = velocities('0:p 0-3:cresc 3:f');
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(up[3]).toBe(velocities('0:f')[0]);
    const down = velocities('0-2:dim');
    expect(down[2]).toBeLessThan(down[1] as number);
    // It stays where the hairpin left it.
    expect(down[3]).toBe(down[2]);
  });

  it('makes accented notes louder, marcato and sfz more so, and only those notes', () => {
    const [plain = 0, accent = 0, marcato = 0, sfz = 0] = velocities('1:accent 2:marcato 3:sfz');
    expect(accent).toBeGreaterThan(plain);
    expect(marcato).toBeGreaterThan(accent);
    expect(sfz).toBeGreaterThan(marcato);
  });

  it('shortens staccato notes without moving the next, and joins slurred and tenuto ones', () => {
    const notes = perform('q q q q', '0:staccato 1:tenuto 2-3:slur');
    expect(notes.map((n) => n.start)).toEqual([0, 0.5, 1, 1.5]);
    expect(notes[0]?.length).toBeLessThan(0.25);
    expect(notes[1]?.length).toBeCloseTo(0.5);
    expect(notes[2]?.length).toBeCloseTo(0.5);
    // The slur's last note isn't joined to what follows it.
    expect(notes[3]?.length).toBeLessThan(0.5);
  });

  it('holds a fermata, and waits at a breath or a caesura', () => {
    expect(perform('q q', '0:fermata')[1]?.start).toBeCloseTo(1);
    const breath = perform('q q', '0:breath')[1]?.start ?? 0;
    const caesura = perform('q q', '0:caesura')[1]?.start ?? 0;
    expect(breath).toBeGreaterThan(0.5);
    expect(caesura).toBeGreaterThan(breath);
  });

  it('slows down after rit. and speeds up after accel.', () => {
    const gaps = (marks: string) => {
      const s = perform('q q q q', marks).map((n) => n.start);
      return s.slice(1).map((t, i) => t - (s[i] as number));
    };
    const [r1 = 0, r2 = 0, r3 = 0] = gaps('1:rit');
    expect(r1).toBeCloseTo(0.5);
    expect(r3).toBeGreaterThan(r2);
    const [, a2 = 0, a3 = 0] = gaps('1:accel');
    expect(a3).toBeLessThan(a2);
  });

  it('moves notes under 8va up an octave, and 8vb or the octave clef down one', () => {
    expect(perform('q q', '0-0:8va').map((n) => n.midis[0])).toEqual([72, 61]);
    expect(perform('q q', '1-1:8vb').map((n) => n.midis[0])).toEqual([60, 49]);
    expect(perform('q q', 'clef8').map((n) => n.midis[0])).toEqual([48, 49]);
  });

  it('is silent for rests, and holds a tied note without striking it again', () => {
    const notes = perform('q~ q rq q', '');
    expect(notes.map((n) => n.start)).toEqual([0, 1.5]);
    expect(notes[0]?.length).toBeGreaterThan(0.9);
  });
});
