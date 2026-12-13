import {
  describeAccidentals,
  initialKeySignature,
  keySignatureKey,
  type KeySignatureState,
  place,
  removeLast,
  standardPosition,
} from './keySignatureModel';

const type = (keys: string[], clef: 'treble' | 'bass' | 'alto' | 'tenor' = 'treble', max = 7) =>
  keys.reduce<KeySignatureState>(
    (s, k) => keySignatureKey(s, k, clef, max) ?? s,
    initialKeySignature,
  );

describe('key signature entry model', () => {
  it('knows where each accidental goes in each clef', () => {
    expect(standardPosition('F', 1, 'treble')).toBe(4); // top line
    expect(standardPosition('B', -1, 'treble')).toBe(0); // middle line
    expect(standardPosition('F', 1, 'bass')).toBe(2);
    expect(standardPosition('F', 1, 'tenor')).toBe(-2);
  });

  it('types letters; a starting b means flats, so "b b e" is B flat, E flat', () => {
    expect(type(['b', 'b', 'e']).accidentals).toEqual([
      { position: 0, accidental: -1 },
      { position: 3, accidental: -1 },
    ]);
    expect(type(['#', 'f', 'c']).accidentals).toEqual([
      { position: 4, accidental: 1 },
      { position: 1, accidental: 1 },
    ]);
    // Later, b is the letter B: all seven sharps end with B sharp.
    const sharps = type(['#', 'f', 'c', 'g', 'd', 'a', 'e', 'b']).accidentals;
    expect(sharps).toHaveLength(7);
    expect(sharps.every((a) => a.accidental === 1)).toBe(true);
    // A letter alone uses the current type; "-" picks flats, and flats then go on with b as B flat.
    expect(type(['-', 'a', 'D']).accidentals.map((a) => a.accidental)).toEqual([-1, -1]);
    expect(type(['-', 'b']).accidentals).toEqual([{ position: 0, accidental: -1 }]);
    expect(type(['g']).accidentals).toEqual([{ position: 5, accidental: 1 }]);
  });

  it('removes the last, stops at the maximum, clamps clicks, and lets other keys through', () => {
    expect(type(['#', 'f', 'c', 'Backspace']).accidentals).toHaveLength(1);
    expect(type(['#', 'f', 'c', 'g'], 'treble', 2).accidentals).toHaveLength(2);
    expect(type(['#', 'Escape']).prefixed).toBe(false);
    expect(keySignatureKey(initialKeySignature, 'x', 'treble', 7)).toBeNull();
    expect(keySignatureKey(initialKeySignature, 'Enter', 'treble', 7)).toBeNull();
    expect(place(initialKeySignature, 20, 7).accidentals[0]?.position).toBe(8);
    expect(place(initialKeySignature, -20, 7, -1).accidentals[0]).toEqual({
      position: -6,
      accidental: -1,
    });
    expect(removeLast(initialKeySignature).accidentals).toEqual([]);
  });

  it('describes what is placed', () => {
    expect(describeAccidentals([], 'treble')).toBe('No accidentals yet.');
    expect(describeAccidentals(type(['b', 'b', 'e']).accidentals, 'treble')).toBe('B♭ E♭');
  });
});
