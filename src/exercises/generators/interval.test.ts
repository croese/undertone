import {
  intervalBetween as intervalBetweenPitches,
  intervalName,
  parseInterval,
} from '../../engine/interval';
import { formatPitch, parsePitch, pitchToMidi } from '../../engine/pitch';
import { createRng } from '../framework/rng';
import type { Mode, Question } from '../framework/types';
import {
  explainInterval,
  type IntervalData,
  intervalGenerator as gen,
  type IntervalParams,
} from './interval';

const p = parsePitch;
const params = (raw: Record<string, unknown>): IntervalParams => gen.parse(raw);

/** A question about `start` → `end` (direction from their order), built by hand. */
function q(
  mode: Mode,
  start: string,
  end: string,
  extra: Partial<IntervalData> = {},
): Question<IntervalData> {
  const s = p(start);
  const e = p(end);
  const up = pitchToMidi(e) >= pitchToMidi(s);
  const interval = parseInterval(
    extra.interval ? intervalName(extra.interval) : intervalName(intervalBetweenPitches(s, e)),
  );
  const data: IntervalData = {
    interval,
    direction: up ? 'up' : 'down',
    style: 'melodic',
    clef: 'treble',
    start: s,
    end: e,
    choices: ['m3', 'M3', 'P4'].map(parseInterval),
    ...extra,
  };
  return {
    id: 'x',
    generator: 'interval',
    mode,
    prompt: { text: '' },
    input: { kind: 'notes', count: 2 },
    data,
  };
}

describe('interval params', () => {
  it('fills defaults and rejects bad values', () => {
    expect(params({ intervals: ['M3'] })).toMatchObject({
      clefs: ['treble'],
      directions: ['up'],
      styles: ['melodic', 'harmonic'],
      maxAccidental: 1,
    });
    expect(() => params({ intervals: ['P3'] })).toThrow();
    expect(() => params({ intervals: ['M10'] })).toThrow();
    expect(() => params({ intervals: [] })).toThrow();
    expect(() => params({ intervals: ['M3'], range: ['C4', 'H9'] })).toThrow();
    expect(() => params({ intervals: ['M3'], tempo: 3 })).toThrow();
  });
});

describe('interval generation', () => {
  const base = params({
    intervals: ['m3', 'M3', 'P5'],
    clefs: ['treble', 'bass'],
    directions: ['up', 'down'],
    range: ['C3', 'C6'],
  });

  it('is repeatable and stays within the limits', () => {
    expect(gen.generate(createRng(7), base, 'read')).toEqual(
      gen.generate(createRng(7), base, 'read'),
    );
    for (let seed = 0; seed < 200; seed++) {
      const { data } = gen.generate(createRng(seed), base, 'read');
      expect(['m3', 'M3', 'P5']).toContain(intervalName(data.interval));
      expect(intervalName(intervalBetweenPitches(data.start, data.end))).toBe(
        intervalName(data.interval),
      );
      for (const n of [data.start, data.end]) {
        expect(Math.abs(n.accidental)).toBeLessThanOrEqual(1);
        expect(pitchToMidi(n)).toBeGreaterThanOrEqual(pitchToMidi(p('C3')) - 2);
        expect(pitchToMidi(n)).toBeLessThanOrEqual(pitchToMidi(p('C6')) + 2);
      }
      const goesUp = pitchToMidi(data.end) > pitchToMidi(data.start);
      expect(goesUp).toBe(data.direction === 'up');
    }
  });

  it('keeps starting notes natural when asked', () => {
    const naturals = params({ intervals: ['M3'], startMaxAccidental: 0 });
    for (let seed = 0; seed < 50; seed++) {
      expect(gen.generate(createRng(seed), naturals, 'read').data.start.accidental).toBe(0);
    }
  });

  it('builds a prompt and input for each mode', () => {
    const read = gen.generate(createRng(3), base, 'read');
    expect(read.prompt.text).toBe('Name this interval.');
    expect(read.prompt.staff?.columns.flatMap((c) => c.notes)).toHaveLength(2);
    expect(read.prompt.audio).toBeUndefined();
    expect(read.input).toEqual({
      kind: 'choice',
      options: [
        { id: 'm3', label: 'm3', longLabel: 'minor 3rd' },
        { id: 'M3', label: 'M3', longLabel: 'major 3rd' },
        { id: 'P5', label: 'P5', longLabel: 'perfect 5th' },
      ],
    });

    const hear = gen.generate(createRng(3), base, 'hear');
    expect(hear.prompt.staff).toBeUndefined();
    expect(hear.prompt.audio?.flat()).toHaveLength(2);

    const write = gen.generate(createRng(3), base, 'write');
    expect(write.prompt.text).toMatch(/^Write a (minor|major|perfect) \w+ (above|below) \S+\.$/);
    expect(write.input).toMatchObject({ kind: 'staff', given: [[write.data.start]] });

    const play = gen.generate(createRng(3), base, 'play');
    expect(play.prompt.text).toMatch(/^Play a /);
    expect(play.prompt.staff?.columns[0]?.notes[0]?.pitch).toEqual(play.data.start);
    expect(play.input).toEqual({ kind: 'notes', count: 2 });
  });

  it('plays melodic intervals as two steps and harmonic ones as one', () => {
    const melodic = gen.generate(
      createRng(1),
      params({ intervals: ['M3'], styles: ['melodic'] }),
      'hear',
    );
    expect(melodic.prompt.audio).toHaveLength(2);
    expect(melodic.prompt.text).toMatch(/second higher/);
    const harmonic = gen.generate(
      createRng(1),
      params({ intervals: ['M3'], styles: ['harmonic'] }),
      'hear',
    );
    expect(harmonic.prompt.audio).toHaveLength(1);
    expect(harmonic.prompt.text).toMatch(/together/);
  });

  it('says so when nothing fits the params', () => {
    const impossible = params({ intervals: ['P8'], range: ['C4', 'E4'] });
    expect(() => gen.generate(createRng(1), impossible, 'read')).toThrow(/No notes fit/);
  });
});

describe('explainInterval', () => {
  it('counts letters for the number and half steps for the quality', () => {
    expect(explainInterval(p('E4'), p('G♯4'))).toBe(
      'E4–G♯4: E F G = 3 letter names → a 3rd; 4 half steps → major 3rd.',
    );
    expect(explainInterval(p('C5'), p('C4'))).toBe(
      'C4–C5: C D E F G A B C = 8 letter names → an octave; 12 half steps → perfect octave.',
    );
    expect(explainInterval(p('D4'), p('D4'))).toMatch(/1 letter name → a unison; 0 half steps/);
  });
});

describe('checking read and hear answers', () => {
  it('accepts the right interval', () => {
    const r = gen.check(q('read', 'E4', 'G♯4'), { kind: 'choice', id: 'M3' });
    expect(r.correct).toBe(true);
    expect(r.confusion).toBeUndefined();
    expect(r.feedback.message).toMatch(/^Yes: M3\./);
    expect(r.feedback.answer.columns.flatMap((c) => c.notes.map((n) => n.mark))).toEqual([
      'correct',
      'correct',
    ]);
  });

  it('explains a wrong choice and logs the confusion', () => {
    const r = gen.check(q('read', 'E4', 'G♯4'), { kind: 'choice', id: 'm3' });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toBe(
      "It's a M3, not a m3. E4–G♯4: E F G = 3 letter names → a 3rd; 4 half steps → major 3rd.",
    );
    expect(r.confusion).toEqual({ topic: 'interval', expected: 'M3', given: 'm3' });
    expect(r.feedback.audio).toEqual([[64], [68]]);
  });

  it('compares sizes in half steps for hear mode', () => {
    const r = gen.check(q('hear', 'E4', 'G♯4'), { kind: 'choice', id: 'P4' });
    expect(r.feedback.message).toBe(
      "It's a M3, not a P4. A major 3rd spans 4 half steps; a perfect 4th spans 5.",
    );
  });
});

describe('checking written answers', () => {
  const question = q('write', 'E4', 'G♯4');
  const write = (...columns: string[][]) =>
    gen.check(question, { kind: 'staff', columns: columns.map((c) => c.map(p)) });

  it('accepts the note in the same column or the next', () => {
    expect(write(['E4', 'G♯4']).correct).toBe(true);
    expect(write(['E4'], ['G♯4']).correct).toBe(true);
  });

  it('spots the right sound with the wrong letter', () => {
    const r = write(['E4'], ['A♭4']);
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(
      /^E4 to A♭4 is a diminished 4th; a major 3rd above E4 is G♯4\. Right sound, wrong letter/,
    );
    expect(r.confusion).toEqual({ topic: 'interval', expected: 'M3', given: 'd4' });
    expect(r.feedback.given?.columns.map((c) => c.notes.map((n) => n.mark))).toEqual([
      ['correct'],
      ['wrong'],
    ]);
  });

  it('names a wrong quality', () => {
    const r = write(['E4', 'G4']);
    expect(r.feedback.message).toMatch(/^E4 to G4 is a minor 3rd; a major 3rd above E4 is G♯4\./);
    expect(r.confusion?.given).toBe('m3');
  });

  it('catches the wrong side, a missing start note and extra notes', () => {
    expect(write(['E4'], ['C4']).feedback.message).toMatch(
      /^C4 is below E4\. A major 3rd above E4 is G♯4\./,
    );
    expect(write(['G♯4']).feedback.message).toMatch(/^Keep E4 on the staff/);
    expect(write(['E4']).feedback.message).toBe('Add one note above E4.');
    expect(write(['E4', 'G♯4', 'B4']).feedback.message).toBe('Write just one note besides E4.');
    expect(write(['E4']).confusion).toBeUndefined();
  });

  it('handles notes too far apart to name', () => {
    // C♭4–E𝄪4 is three half steps wider than a major 3rd: past doubly augmented.
    const r = gen.check(q('write', 'C♭4', 'E♭4'), {
      kind: 'staff',
      columns: [[p('C♭4')], [p('E𝄪4')]],
    });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/E𝄪4 isn't a standard interval from C♭4/);
    expect(r.confusion?.given).toBe('E𝄪4');
  });

  it('works downward too', () => {
    const down = q('write', 'C5', 'A4');
    expect(down.data.direction).toBe('down');
    expect(gen.check(down, { kind: 'staff', columns: [[p('C5'), p('A4')]] }).correct).toBe(true);
    expect(
      gen.check(down, { kind: 'staff', columns: [[p('C5')], [p('E5')]] }).feedback.message,
    ).toMatch(/^E5 is above C5\./);
  });
});

describe('checking played answers', () => {
  const question = q('play', 'E4', 'G♯4');
  const play = (...midis: number[]) => gen.check(question, { kind: 'notes', midis });

  it('accepts the two notes in any order, spelled as expected', () => {
    const r = play(68, 64);
    expect(r.correct).toBe(true);
    expect(r.feedback.given?.columns[0]?.notes.map((n) => formatPitch(n.pitch))).toEqual([
      'E4',
      'G♯4',
    ]);
  });

  it('names what was played', () => {
    const r = play(64, 69);
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toBe(
      'You played E4 and A4: 5 half steps, a perfect 4th. A major 3rd above E4 is G♯4 (4 half steps).',
    );
    expect(r.confusion).toEqual({ topic: 'interval', expected: 'M3', given: 'P4' });
  });

  it('asks for the starting note and for exactly two notes', () => {
    expect(play(65, 69).feedback.message).toMatch(/^Start from E4: you played F4 and A4\./);
    expect(play(64, 68, 71).feedback.message).toMatch(/^Play exactly two notes: you played 3/);
    expect(play(64, 64).feedback.message).toMatch(/you played 1 \(E4\)/);
  });

  it('hints at the octave buttons when a low interval is played an octave up', () => {
    const low = q('play', 'E2', 'G2', { clef: 'bass' });
    const r = gen.check(low, { kind: 'notes', midis: [52, 55] });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/reach down to E2, use its octave-down button/);
  });
});
