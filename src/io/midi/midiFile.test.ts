import { describe, expect, it } from 'vitest';
import { readMidiFile } from '../../test/readMidiFile';
import { midiFileName, PPQ, stepsToNotes, varLen, writeMidiFile } from './midiFile';

describe('varLen', () => {
  it('encodes the spec examples', () => {
    expect(varLen(0)).toEqual([0x00]);
    expect(varLen(0x40)).toEqual([0x40]);
    expect(varLen(0x7f)).toEqual([0x7f]);
    expect(varLen(0x80)).toEqual([0x81, 0x00]);
    expect(varLen(0x2000)).toEqual([0xc0, 0x00]);
    expect(varLen(0x3fff)).toEqual([0xff, 0x7f]);
    expect(varLen(0x4000)).toEqual([0x81, 0x80, 0x00]);
    expect(varLen(0x0fffffff)).toEqual([0xff, 0xff, 0xff, 0x7f]);
  });

  it('refuses what it cannot encode', () => {
    expect(() => varLen(-1)).toThrow();
    expect(() => varLen(0x10000000)).toThrow();
    expect(() => varLen(1.5)).toThrow();
  });
});

describe('writeMidiFile', () => {
  it('writes a format-0 file with a name, tempo and 4/4', () => {
    const file = readMidiFile(writeMidiFile([], { name: 'Test ♭', bpm: 100 }));
    expect(file).toMatchObject({ format: 0, tracks: 1, ppq: PPQ, name: 'Test ♭' });
    expect(file.microsPerQuarter).toBe(600_000);
    expect(file.timeSignature).toEqual([4, 2, 24, 8]);
    expect(file.notes).toEqual([]);
  });

  it('converts seconds to ticks at the tempo (120 bpm: one second = two beats)', () => {
    const bytes = writeMidiFile([
      { midi: 60, start: 0, duration: 0.5 },
      { midi: 64, start: 0.5, duration: 1, velocity: 100 },
    ]);
    const file = readMidiFile(bytes);
    expect(file.microsPerQuarter).toBe(500_000);
    expect(file.notes).toEqual([
      { midi: 60, channel: 1, velocity: 90, startTick: 0, endTick: PPQ },
      { midi: 64, channel: 1, velocity: 100, startTick: PPQ, endTick: 3 * PPQ },
    ]);
    expect(file.endTick).toBe(3 * PPQ);
  });

  it('puts a note on its own channel when it has one (M8c: drums on 10)', () => {
    const file = readMidiFile(
      writeMidiFile(
        [
          { midi: 60, start: 0, duration: 0.5 },
          { midi: 36, start: 0, duration: 0.1, channel: 10 },
        ],
        { channel: 3 },
      ),
    );
    expect(file.notes.map((n) => [n.midi, n.channel])).toEqual([
      [60, 3],
      [36, 10],
    ]);
  });

  it('writes chords as notes that start and end together', () => {
    const file = readMidiFile(writeMidiFile(stepsToNotes([[60, 64, 67]], 2)));
    expect(file.notes.map((n) => [n.midi, n.startTick, n.endTick])).toEqual([
      [60, 0, 4 * PPQ],
      [64, 0, 4 * PPQ],
      [67, 0, 4 * PPQ],
    ]);
  });

  it('ends a repeated note before starting it again', () => {
    // [[60],[60]]: the first note's off and the second's on share a tick; the off must come first.
    const file = readMidiFile(writeMidiFile(stepsToNotes([[60], [60]], 0.5)));
    expect(file.notes.map((n) => [n.startTick, n.endTick])).toEqual([
      [0, PPQ],
      [PPQ, 2 * PPQ],
    ]);
  });

  it('uses the chosen channel and clamps velocity', () => {
    const file = readMidiFile(
      writeMidiFile([{ midi: 60, start: 0, duration: 1, velocity: 300 }], { channel: 10 }),
    );
    expect(file.notes[0]).toMatchObject({ channel: 10, velocity: 127 });
  });

  it('gives every note at least one tick', () => {
    const file = readMidiFile(writeMidiFile([{ midi: 60, start: 1, duration: 0 }]));
    expect(file.notes[0]).toMatchObject({ startTick: 2 * PPQ, endTick: 2 * PPQ + 1 });
  });

  it('rejects notes outside 0–127', () => {
    expect(() => writeMidiFile([{ midi: 128, start: 0, duration: 1 }])).toThrow(/MIDI note/);
  });
});

describe('stepsToNotes', () => {
  it('times steps like playSteps, with rests and per-step lengths', () => {
    expect(stepsToNotes([[60], [], [62, 65]], [0.75, 0.5, 2])).toEqual([
      { midi: 60, start: 0, duration: 0.75 },
      { midi: 62, start: 1.25, duration: 2 },
      { midi: 65, start: 1.25, duration: 2 },
    ]);
  });

  it('repeats the last length when there are more steps than lengths', () => {
    expect(stepsToNotes([[60], [62], [64]], [1, 0.5]).map((n) => n.start)).toEqual([0, 1, 1.5]);
  });
});

describe('midiFileName', () => {
  it('makes a safe file name', () => {
    expect(midiFileName('Cadence in B♭ major')).toBe('cadence-in-bb-major.mid');
    expect(midiFileName('F♯ minor: V⁶₅')).toBe('fs-minor-v65.mid');
    expect(midiFileName('***')).toBe('undertone.mid');
  });
});
