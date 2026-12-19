import { describe, expect, it } from 'vitest';
import { allKeys, isInKey, key } from './key';
import {
  formatPitch,
  formatPitchName,
  parsePitch,
  parsePitchName,
  pitchToMidi,
  staffStep,
} from './pitch';
import {
  buildStack,
  isPandiatonic,
  keyNoteAt,
  makePolychord,
  neighbourIntervals,
  planeExactly,
  planeInKey,
  polychordName,
  readPlaning,
  readStack,
  restack,
  STACK_KINDS,
  stackSymbol,
} from './sonority';

const C = key('C', 'major');
const ps = (t: string) => t.split(' ').map(parsePitch);
const text = (p: readonly { letter: string }[] | null) =>
  p?.map((x) => formatPitch(x as Parameters<typeof formatPitch>[0])).join(' ');

describe('stacks', () => {
  it('restacks the notes of Dm11 as the book does (§32.5)', () => {
    const dm11 = ['D', 'F', 'A', 'C', 'E', 'G'].map(parsePitchName);
    expect(text(restack(dm11, 'tertian', 4))).toBe('D4 F4 A4 C5 E5 G5');
    expect(text(restack(dm11, 'quartal', 3))).toBe('E3 A3 D4 G4 C5 F5');
    expect(text(restack(dm11, 'quintal', 2))).toBe('F2 C3 G3 D4 A4 E5');
    expect(text(restack(dm11, 'secundal', 4))).toBe('C4 D4 E4 F4 G4 A4');
    expect(restack(['C', 'E', 'G'].map(parsePitchName), 'quartal', 4)).toBeNull();
  });

  it('builds a stack in any key and reads it back', () => {
    for (const k of allKeys('major'))
      for (const kind of STACK_KINDS) {
        const notes = buildStack(k, { ...k.tonic, octave: 3 }, kind, 4);
        expect(notes.every((n) => isInKey(n, k))).toBe(true);
        expect(readStack(notes)).toEqual({ kind, all: true });
      }
  });

  it('reads "mostly", and says nothing without a majority', () => {
    expect(readStack(ps('C3 F3 B♭3 D4'))).toEqual({ kind: 'quartal', all: false });
    expect(readStack(ps('C4 E4 A4'))).toBeNull();
    expect(readStack(ps('C4 F4'))).toBeNull();
    expect(neighbourIntervals(ps('F3 B3 E4'))).toEqual(['A4', 'P4']);
  });
});

describe('polychords', () => {
  it('puts one chord over the other without overlap, and names them without inversions', () => {
    const p = makePolychord('D/F♯', 'C/G');
    expect(polychordName(p)).toBe('D over C');
    expect(text(p.lowerNotes)).toBe('G2 C3 E3');
    for (const lower of ['C', 'E♭', 'Gm', 'B♭', 'A7'])
      for (const upper of ['D', 'F♯', 'B', 'D♭7']) {
        const each = makePolychord(upper, lower);
        expect(each.lowerNotes.every((n) => pitchToMidi(n) < 60)).toBe(true);
        expect(each.upperNotes.every((n) => pitchToMidi(n) >= 60)).toBe(true);
      }
    expect(pitchToMidi(p.upperNotes[0] ?? parsePitch('C0'))).toBeGreaterThan(64);
  });
});

describe('planing', () => {
  const ninth = ps('F3 A3 C4 E♭4 G4');
  it('keeps one chord type when exact (the book’s dominant ninths under a melody)', () => {
    const chords = planeExactly(ninth, ps('G4 A4 G4 F4 E4'));
    expect(text(chords[1] ?? [])).toBe('G3 B3 D4 F4 A4');
    expect(text(chords[3] ?? [])).toBe('E♭3 G3 B♭3 D♭4 F4');
    expect(text(chords[4] ?? [])).toBe('D3 F♯3 A3 C4 E4');
    expect(readPlaning(chords)).toBe('exact');
  });
  it('changes chord types within a key', () => {
    const chords = planeInKey(ps('C4 E4 G4'), ps('G4 A4 B4'), C);
    expect(chords.map(text)).toEqual(['C4 E4 G4', 'D4 F4 A4', 'E4 G4 B4']);
    expect(readPlaning(chords)).toBe('inKey');
  });
  it('names every chord planed within any key, and never a chord by its root alone', () => {
    for (const k of allKeys('major'))
      for (const size of [3, 4, 5])
        for (let degree = 0; degree < 7; degree++) {
          const bass = keyNoteAt(k, staffStep({ ...k.tonic, octave: 3 }) + degree);
          const notes = buildStack(k, bass, 'tertian', size);
          const suffix = stackSymbol(notes).slice(formatPitchName(bass).length);
          const isMajorTriad = size === 3 && [0, 3, 4].includes(degree);
          expect(suffix === '', `${formatPitch(bass)} ${String(size)}`).toBe(isMajorTriad);
          expect(suffix).not.toMatch(/ /);
          if (size === 5)
            expect(suffix).toBe(['Δ9', 'm9', 'm7(♭9)', 'Δ9', '9', 'm9', 'm7(♭5,♭9)'][degree]);
        }
    expect(stackSymbol(ps('C4 D♯4 A4'))).not.toBe('C');
  });
  it('isn’t planing when the voices move on their own', () => {
    expect(readPlaning([ps('C4 E4 G4'), ps('C4 F4 A4')])).toBeNull();
    expect(readPlaning([ps('C4 E4 G4')])).toBeNull();
  });
});

describe('pandiatonic chords', () => {
  it('stay in the key and rub a 2nd', () => {
    expect(isPandiatonic([ps('C3 G3 D4 E4')], C)).toBe(true);
    expect(isPandiatonic([ps('C3 E3 G3')], C)).toBe(false);
    expect(isPandiatonic([ps('C3 D3 F♯3')], C)).toBe(false);
  });
});
