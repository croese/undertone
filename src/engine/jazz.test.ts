import { describe, expect, it } from 'vitest';
import { key } from './key';
import {
  formatPitch,
  formatPitchName,
  parsePitch,
  parsePitchName,
  pitchClass,
  pitchToMidi,
} from './pitch';
import {
  identifyJazz,
  JAZZ_SUFFIXES,
  NAMER_SUFFIXES,
  makeJazzChord,
  memberName,
  parseJazzSymbol,
  stackJazzChord,
} from './jazz';

const midis = (text: string) => text.split(' ').map((n) => pitchToMidi(parsePitch(n)));
const named = (text: string, k = key('C', 'major')) =>
  identifyJazz(midis(text), k).map((r) => r.chord.symbol);
const degrees = (symbol: string) => parseJazzSymbol(symbol).members.map(memberName).join(' ');

// The book's own chords (tests/fixtures/book/ch31.json) are checked in book.test.ts.
describe('spelling', () => {
  it('writes the altered notes as the book does, agreeing with the 7th', () => {
    const shown = (s: string) => parseJazzSymbol(s).shown.map(formatPitchName).join(' ');
    expect(shown('C7(♯9,♯5)')).toBe('C E A♭ B♭ E♭');
    expect(shown('E7(♯11,♯9,♯5)')).toBe('E G♯ C D G B♭');
    // D♭7(♯9) and A♭7(♯9) as in the book's guide-tone figure: E and B, not F♭ and C♭.
    expect(shown('D♭7(♯9)')).toBe('D♭ F A♭ C♭ E');
    expect(shown('A♭7(♯9,♯5)')).toBe('A♭ C E G♭ B');
    expect(shown('CΔ7(♯5)')).toBe('C E G♯ B');
    // An augmented triad's 5th, as in the book's C+7; an altered dominant's is A♭.
    expect(shown('C+7')).toBe('C E G♯ B♭');
    expect(shown('C7(♯5)')).toBe('C E A♭ B♭');
    expect(shown('C9(♯11)')).toBe('C E G B♭ D F♯');
  });
});

describe('symbols', () => {
  it('reads the same chord written in other ways', () => {
    for (const [other, book] of [
      ['Cmaj7', 'CΔ7'],
      ['CM7', 'CΔ7'],
      ['C^7', 'CΔ7'],
      ['Cma7', 'CΔ7'],
      ['C7+9', 'C7(♯9)'],
      ['CΔ', 'CΔ7'],
      ['C-7', 'Cm7'],
      ['Cmin9', 'Cm9'],
      ['Cø7', 'Cm7(♭5)'],
      ['Cø', 'Cm7(♭5)'],
      ['Cm7b5', 'Cm7(♭5)'],
      ['C7#9', 'C7(♯9)'],
      ['C7b9', 'C7(♭9)'],
      ['C7(+9,-5)', 'C7(♯9,♭5)'],
      ['C7♭5♯9', 'C7(♯9,♭5)'],
      ['Cm(maj7)', 'CmΔ7'],
      ['C69', 'C6/9'],
      ['C7sus4', 'C7sus'],
      ['Cadd9', 'C(add9)'],
      ['C2', 'C(add9)'],
      ['Cdim7', 'C°7'],
      ['Co7', 'C°7'],
      ['Bb13', 'B♭13'],
      ['F#m11', 'F♯m11'],
      ['C7 (13)', 'C7(13)'],
      // "-" right after the root is minor; after a number or in brackets it's a flat.
      ['C-', 'Cm'],
      ['C-6', 'Cm6'],
      ['C-9', 'Cm9'],
      ['C–9', 'Cm9'],
      ['C-11', 'Cm11'],
      ['C-13', 'Cm13'],
      ['B♭-9', 'B♭m9'],
      ['C-Δ9', 'CmΔ9'],
      ['C-7-5', 'Cm7(♭5)'],
      ['C7-9', 'C7(♭9)'],
      ['C7(-9)', 'C7(♭9)'],
      ['C(-9)', 'C(add♭9)'],
      ['C-5', 'C(♭5)'],
      ['CmMaj7', 'CmΔ7'],
      ['Cm(Maj7)', 'CmΔ7'],
      ['CmMA7', 'CmΔ7'],
      ['CMI(MA7)', 'CmΔ7'],
      ['CMaj7', 'CΔ7'],
      ['CMA7', 'CΔ7'],
      ['CMA9', 'CΔ9'],
      ['CMAJ7', 'CΔ7'],
      ['CMI7', 'Cm7'],
      ['CMI9', 'Cm9'],
      ['CMIN7', 'Cm7'],
    ] as const)
      expect(parseJazzSymbol(other).symbol, other).toBe(book);
  });

  it('keeps its own symbols when they are read again', () => {
    for (const s of JAZZ_SUFFIXES) {
      const c = makeJazzChord({ letter: 'E', accidental: -1 }, s);
      expect(c.suffix).toBe(s);
      expect(parseJazzSymbol(c.symbol)).toEqual(c);
    }
  });

  it('follows the rules of §31.1–31.3', () => {
    expect(degrees('C13')).toBe('1 3 5 ♭7 9 11 13');
    expect(degrees('C9(13)')).toBe('1 3 5 ♭7 9 13');
    expect(degrees('CΔ13')).toBe('1 3 5 7 9 11 13');
    // sus takes the place of the 3rd and the 11th.
    expect(degrees('C13sus')).toBe('1 4 5 ♭7 9 13');
    // ♭13 keeps the 5th, ♯5 replaces it.
    expect(degrees('C7(♭13)')).toBe('1 3 5 ♭7 ♭13');
    expect(degrees('C7(♯5)')).toBe('1 3 ♯5 ♭7');
    expect(degrees('C7(♭9,♯9)')).toBe('1 3 5 ♭7 ♭9 ♯9');
    expect(degrees('C+7')).toBe('1 3 ♯5 ♭7');
    // C♭9, C(♭9) and C7(♭9) are three different chords (§31.1).
    expect(parseJazzSymbol('C♭9').tones.map(formatPitchName)).toEqual([
      'C♭',
      'E♭',
      'G♭',
      'B𝄫',
      'D♭',
    ]);
    expect(degrees('C(♭9)')).toBe('1 3 5 ♭9');
    expect(degrees('C7(♭9)')).toBe('1 3 5 ♭7 ♭9');
  });

  it('says what it cannot read', () => {
    expect(() => parseJazzSymbol('C7alt')).toThrow(/which 5th and 9th/);
    expect(() => parseJazzSymbol('C7(♭11)')).toThrow(/major 3rd/);
    expect(() => parseJazzSymbol('C7(♯13)')).toThrow(/minor 7th/);
    expect(() => parseJazzSymbol('C7(5)')).toThrow(/already there/);
    expect(() => parseJazzSymbol('C7(♯11,♭5)')).toThrow(/same key/);
    expect(() => parseJazzSymbol('C7/E')).toThrow();
    expect(() => parseJazzSymbol('Cwhat')).toThrow(/don't know/);
    expect(() => parseJazzSymbol('H7')).toThrow(/note name/);
    expect(() => parseJazzSymbol('')).toThrow(/note name/);
  });

  it('holds a different set of notes for every chord in the list', () => {
    const sets = JAZZ_SUFFIXES.map((s) =>
      makeJazzChord({ letter: 'C', accidental: 0 }, s)
        .tones.map(pitchClass)
        .sort((a, b) => a - b)
        .join(),
    );
    expect(new Set(sets).size).toBe(sets.length);
  });

  it('stacks a chord upwards, an added 9th inside the triad', () => {
    const stack = (s: string) => stackJazzChord(parseJazzSymbol(s)).map(formatPitch).join(' ');
    expect(stack('C13(♯11)')).toBe('C4 E4 G4 B♭4 D5 F♯5 A5');
    expect(stack('C(add9)')).toBe('C4 E4 G4 D4');
    expect(stack('C7(♯9)')).toBe('C4 E4 G4 B♭4 E♭5');
  });
});

describe('identifyJazz', () => {
  it('names chords from their root, with or without the 5th', () => {
    expect(named('C3 E3 B♭3 D4 A4')[0]).toBe('C9(13)');
    expect(named('D3 F3 C4 E4 A4')[0]).toBe('Dm9');
    expect(named('G2 F3 B3 E♭4 B♭4')[0]).toBe('G7(♯9,♯5)');
    expect(named('F2 B♭3 E♭4 G♭4 D5')[0]).toBe('F13sus(♭9)');
    expect(named('C3 E3 A3 D4 G4')[0]).toBe('C6/9');
  });

  it('names every chord of the list, whatever the root, from a full stack', () => {
    for (const s of JAZZ_SUFFIXES)
      for (const root of ['C', 'F♯', 'B♭'])
        expect(
          named(
            stackJazzChord(makeJazzChord(parsePitchName(root), s), 3)
              .map(formatPitch)
              .join(' '),
          )[0],
        ).toBeDefined();
    for (const s of JAZZ_SUFFIXES) {
      const notes = stackJazzChord(makeJazzChord({ letter: 'C', accidental: 0 }, s), 3);
      expect(identifyJazz(notes.map(pitchToMidi))[0]?.chord.symbol, s).toBe(`C${s}`);
    }
  });

  it('prefers the chord standing on its root, for every type the namer knows, on all 12 roots', () => {
    for (const s of NAMER_SUFFIXES)
      for (let pc = 0; pc < 12; pc++) {
        const root = { letter: 'C', accidental: 0 } as const;
        const held = stackJazzChord(makeJazzChord(root, s), 3).map((p) => pitchToMidi(p) + pc);
        const best = identifyJazz(held)[0];
        expect(best?.rootInBass, `${s} on ${String(pc)}`).toBe(true);
        expect(best?.missing).toEqual([]);
        expect(best?.chord.suffix).toBe(makeJazzChord(root, s).suffix);
      }
  });

  it('gives a rootless voicing its readings a tritone apart', () => {
    const readings = identifyJazz(midis('B♭3 D4 E4 A4'));
    const symbols = readings.map((r) => r.chord.symbol);
    expect(symbols).toContain('C9(13)');
    expect(symbols.some((s) => /^[F♯G♭]{2}7\(♯9,♯5\)$/.test(s))).toBe(true);
    expect(readings.find((r) => r.chord.symbol === 'C9(13)')?.missing).toEqual(['root', '5th']);
  });

  it('spells the held notes as the chord it names, and has nothing to say about a cluster', () => {
    expect(identifyJazz(midis('C3 E3 B♭3 E♭4'))[0]?.pitches.map(formatPitch)).toEqual([
      'C3',
      'E3',
      'B♭3',
      'E♭4',
    ]);
    expect(named('C4 C♯4 D4 D♯4')).toEqual([]);
    expect(named('C4 E4')).toEqual([]);
  });
});
