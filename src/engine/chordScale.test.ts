import { describe, expect, it } from 'vitest';
import {
  chordGaps,
  fittingScales,
  harmonizeBebop,
  sameNotes,
  SCALE_INFO,
  scaleOverChord,
  usualScales,
} from './chordScale';
import { JAZZ_SUFFIXES, makeJazzChord, parseJazzSymbol } from './jazz';
import { key } from './key';
import { formatPitch, formatPitchName, parsePitchName, pitchClass } from './pitch';
import { SCALE_TYPES, scale } from './scale';

const names = (symbol: string, type: Parameters<typeof scaleOverChord>[1]) =>
  scaleOverChord(parseJazzSymbol(symbol), type)
    .map((n) => formatPitchName(n.pitch))
    .join(' ');

// The book's table (§31.10) is checked in book.test.ts.
describe('chord-scale relationships', () => {
  it('finds the gaps and how they can be filled', () => {
    expect(chordGaps(parseJazzSymbol('GΔ7(♯11)'))).toEqual([
      { from: 0, to: 4, fills: [[2]] },
      { from: 7, to: 11, fills: [[9]] },
    ]);
    expect(chordGaps(parseJazzSymbol('Cm7'))[0]).toEqual({ from: 0, to: 3, fills: [[1], [2]] });
  });

  it('lists every scale that fits, where the book gives only the usual ones', () => {
    expect(fittingScales(parseJazzSymbol('C7'))).toEqual([
      'mixolydian',
      'lydianDominant',
      'octatonicHalfWhole',
      'mixolydianFlat6',
    ]);
    expect(fittingScales(parseJazzSymbol('C7(♯5)'))).toEqual([
      'altered',
      'wholeTone',
      'mixolydianFlat6',
    ]);
    expect(fittingScales(parseJazzSymbol('C7(♭5)'))).toEqual([
      'lydianDominant',
      'altered',
      'wholeTone',
      'octatonicHalfWhole',
    ]);
    expect(fittingScales(parseJazzSymbol('Cm7'))).toEqual([
      'dorian',
      'naturalMinor',
      'phrygian',
      'phrygianDorian',
    ]);
  });

  it('offers only fills that end up in a scale, and has none for a chord that is one already', () => {
    const fills = (s: string) => chordGaps(parseJazzSymbol(s)).map((g) => g.fills);
    expect(fills('C7')).toEqual([
      [[2], [1, 3]],
      [[5], [6]],
      [[8], [9]],
    ]);
    expect(fills('CΔ7')).toEqual([[[2]], [[5], [6]], [[9]]]);
    for (const s of ['C13(♯11)', 'CΔ13(♯11)', 'Cm13']) expect(fills(s)).toEqual([]);
    // Each scale that fits is one choice from each gap, for every chord on the list.
    for (const s of JAZZ_SUFFIXES) {
      const chord = makeJazzChord(parsePitchName('C'), s);
      for (const t of fittingScales(chord)) {
        const own = scale(parsePitchName('C'), t).map((p) => (pitchClass(p) + 12) % 12);
        for (const g of chordGaps(chord))
          expect(g.fills, `${s} ${t}`).toContainEqual(own.filter((n) => n > g.from && n < g.to));
      }
    }
  });

  it('gives a plain extension the scales of its seventh chord that hold it', () => {
    expect(usualScales(parseJazzSymbol('C9(13)'))).toEqual(['mixolydian']);
    expect(usualScales(parseJazzSymbol('CΔ9'))).toEqual(['major', 'lydian']);
    expect(usualScales(parseJazzSymbol('Cm13'))).toEqual(['dorian']);
    expect(usualScales(parseJazzSymbol('C7(♭9,♯5)'))).toEqual(['altered']);
    expect(usualScales(parseJazzSymbol('C9sus'))).toContain('mixolydian');
  });

  it('finds a scale for every chord of §31.4, on any root, holding all its notes', () => {
    for (const s of JAZZ_SUFFIXES)
      for (const root of ['C', 'F♯', 'A♭']) {
        const chord = makeJazzChord(parsePitchName(root), s);
        const scales = usualScales(chord);
        // m13(♯11) has a ♯11 a half step under its 5th: any way to fill the gap below it breaks a rule.
        if (s === 'm13(♯11)') {
          expect(scales).toEqual([]);
          continue;
        }
        expect(scales.length, chord.symbol).toBeGreaterThan(0);
        for (const t of scales) {
          const notes = scaleOverChord(chord, t);
          const pcs = notes.map((n) => pitchClass(n.pitch));
          expect(
            chord.tones.every((x) => pcs.includes(pitchClass(x))),
            chord.symbol,
          ).toBe(true);
          expect(notes.filter((n) => n.member).length).toBe(chord.tones.length);
          expect(notes.every((n) => Math.abs(n.pitch.accidental) < 2)).toBe(true);
        }
      }
  });

  it('spells the scale around the chord’s own notes', () => {
    expect(names('C7(♯9,♯5)', 'altered')).toBe('C D♭ E♭ E G♭ A♭ B♭');
    expect(names('GΔ7(♯11)', 'lydian')).toBe('G A B C♯ D E F♯');
    const [, second] = scaleOverChord(parseJazzSymbol('C7'), 'mixolydian');
    expect(second).toMatchObject({ degree: '2', member: null });
  });

  it('compares scales by sound, and names every scale', () => {
    const pcs = (t: string) => t.split(' ').map(parsePitchName);
    expect(sameNotes(parsePitchName('C'), 'wholeTone', pcs('C D E G♭ A♭ B♭'))).toBe(true);
    expect(sameNotes(parsePitchName('C'), 'major', pcs('C D E F G A B♭'))).toBe(false);
    for (const t of SCALE_TYPES) expect(SCALE_INFO[t].name).toBeTruthy();
  });

  it('gives modes 2 to 7 of melodic minor the same notes as their parent', () => {
    const modes = [
      'phrygianDorian',
      'lydianAugmented',
      'lydianDominant',
      'mixolydianFlat6',
      'locrianSharp2',
      'altered',
    ] as const;
    const parent = scale(parsePitchName('C'), 'melodicMinor');
    modes.forEach((m, i) => {
      const tonic = parent[i + 1];
      if (!tonic) throw new Error('no note');
      expect(sameNotes(tonic, m, parent), m).toBe(true);
    });
  });
});

describe('the bebop scale in block chords (§31.11, read from its figures)', () => {
  const rows = (mode: 'major' | 'minor') =>
    harmonizeBebop(key('C', mode)).map((c) => c.notes.map(formatPitch).join(' '));
  it('harmonizes major with C6 and B°7', () => {
    expect(harmonizeBebop(key('C', 'major')).map((c) => c.symbol)).toEqual([
      'C6',
      'B°7',
      'C6',
      'B°7',
      'C6',
      'B°7',
      'C6',
      'B°7',
      'C6',
    ]);
    expect(rows('major').slice(0, 3)).toEqual(['E4 G4 A4 C5', 'F4 A♭4 B4 D5', 'G4 A4 C5 E5']);
    expect(rows('major')[5]).toBe('B4 D5 F5 G♯5');
  });
  it('harmonizes minor with Cm6', () => {
    expect(rows('minor')[0]).toBe('E♭4 G4 A4 C5');
    expect(rows('minor')[2]).toBe('G4 A4 C5 E♭5');
    expect(rows('minor')[8]).toBe('E♭5 G5 A5 C6');
  });
});
