import { identifyChord, makeChord, parseChordSymbol } from './chord';
import { key } from './key';
import { parsePitchName } from './pitch';
import {
  diatonicChord,
  parseRoman,
  romanNumeral,
  secondaryChord,
  secondaryReadings,
  tonicizableDegrees,
  withRomanNumerals,
} from './roman';

const rn = (symbol: string, tonic: string, mode: 'major' | 'minor') =>
  romanNumeral(parseChordSymbol(symbol), key(tonic, mode))?.text ?? null;

describe('romanNumeral (diatonic, book ch. 7–8)', () => {
  it('labels every triad in major', () => {
    expect(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°'].map((s) => rn(s, 'C', 'major'))).toEqual([
      'I',
      'ii',
      'iii',
      'IV',
      'V',
      'vi',
      'vii°',
    ]);
  });

  it('labels minor-key chords from natural and raised 6̂/7̂', () => {
    expect(
      ['Am', 'B°', 'C', 'Dm', 'Em', 'E', 'F', 'G', 'G♯°', 'C+'].map((s) => rn(s, 'a', 'minor')),
    ).toEqual(['i', 'ii°', 'III', 'iv', 'v', 'V', 'VI', 'VII', 'vii°', 'III+']);
    expect(rn('F♯°', 'a', 'minor')).toBe('♯vi°');
    expect(rn('Am(maj7)', 'a', 'minor')).toBe('iM7');
  });

  it('labels sevenths and their inversions with figured bass', () => {
    expect(rn('Cmaj7', 'C', 'major')).toBe('IM7');
    expect(rn('G7/B', 'C', 'major')).toBe('V6/5');
    expect(rn('G7/D', 'C', 'major')).toBe('V4/3');
    expect(rn('G7/F', 'C', 'major')).toBe('V4/2');
    expect(rn('Bø7/D', 'C', 'major')).toBe('viiø6/5');
    expect(rn('G♯°7', 'a', 'minor')).toBe('vii°7');
    expect(rn('Fmaj7/A', 'C', 'major')).toBe('IVM6/5');
    expect(rn('E7', 'a', 'minor')).toBe('V7');
    expect(rn('C+maj7', 'a', 'minor')).toBe('III+M7');
  });

  it('M1 acceptance: E♭–G–B♭ in B♭ major is IV', () => {
    const [chord] = withRomanNumerals(
      identifyChord([63, 67, 70], key('B♭', 'major')),
      key('B♭', 'major'),
    );
    expect(`${chord?.symbol ?? ''} — ${chord?.roman ?? ''}`).toBe('E♭ — IV');
  });

  it('returns null for sus chords, and chromatic chords that are no secondary chord', () => {
    expect(rn('Csus4', 'C', 'major')).toBeNull();
    expect(rn('C6', 'C', 'major')).toBeNull();
    expect(romanNumeral(makeChord(parsePitchName('F♯'), 'maj'), key('C', 'major'))).toBeNull();
    const [chord] = withRomanNumerals([makeChord(parsePitchName('F♯'), 'maj')], key('C', 'major'));
    expect(chord?.roman).toBeUndefined();
  });

  it('splits figures for stacked display', () => {
    expect(romanNumeral(parseChordSymbol('G7/B'), key('C', 'major'))).toMatchObject({
      numeral: 'V',
      qualityMark: '',
      figures: ['6', '5'],
      degree: 5,
    });
  });
});

describe('diatonicChord (book ch. 7.2–7.3, 8.3)', () => {
  const label = (k: Parameters<typeof diatonicChord>[0], d: number, seventh = false, inv = 0) =>
    romanNumeral(diatonicChord(k, d, seventh, inv), k)?.text;

  it('builds every triad and seventh in major', () => {
    const d = key('D', 'major');
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => label(d, n))).toEqual([
      'I',
      'ii',
      'iii',
      'IV',
      'V',
      'vi',
      'vii°',
    ]);
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => label(d, n, true))).toEqual([
      'IM7',
      'ii7',
      'iii7',
      'IVM7',
      'V7',
      'vi7',
      'viiø7',
    ]);
    expect(diatonicChord(d, 5, true).symbol).toBe('A7');
  });

  it('uses the raised leading tone for V and vii° in minor', () => {
    const c = key('C', 'minor');
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => label(c, n))).toEqual([
      'i',
      'ii°',
      'III',
      'iv',
      'V',
      'VI',
      'vii°',
    ]);
    expect(label(c, 7, true)).toBe('vii°7');
    expect(diatonicChord(c, 7, true).symbol).toBe('B°7');
  });

  it('inverts, and rejects a degree that does not exist', () => {
    expect(label(key('F', 'major'), 5, true, 1)).toBe('V6/5');
    expect(diatonicChord(key('F', 'major'), 2, false, 1).bass.letter).toBe('B');
    expect(() => diatonicChord(key('F', 'major'), 8)).toThrow();
  });
});

describe('secondary chords (book ch. 17–18)', () => {
  const C = key('C', 'major');
  const c = key('C', 'minor');

  it('can tonicize the major and minor chords only', () => {
    expect(tonicizableDegrees(C)).toEqual([2, 3, 4, 5, 6]);
    expect(tonicizableDegrees(c)).toEqual([3, 4, 5, 6, 7]);
  });

  it('builds secondary dominants and leading-tone chords', () => {
    const symbol = (k: typeof C, degree: number, type: Parameters<typeof secondaryChord>[2]) =>
      secondaryChord(k, degree, type).symbol;
    expect(symbol(C, 5, 'V')).toBe('D');
    expect(symbol(C, 5, 'V7')).toBe('D7');
    expect(symbol(C, 2, 'V7')).toBe('A7');
    expect(symbol(C, 4, 'V7')).toBe('C7');
    expect(symbol(C, 5, 'vii°7')).toBe('F♯°7');
    expect(symbol(C, 5, 'viiø7')).toBe('F♯ø7');
    expect(symbol(C, 2, 'vii°7')).toBe('C♯°7');
    expect(symbol(c, 6, 'V7')).toBe('E♭7');
    expect(symbol(c, 4, 'vii°7')).toBe('E°7');
    expect(() => secondaryChord(C, 2, 'viiø7')).toThrow();
    expect(() => secondaryChord(C, 7, 'V')).toThrow();
  });

  it('names them, with inversions', () => {
    expect(rn('D7', 'C', 'major')).toBe('V7/V');
    expect(rn('D7/C', 'C', 'major')).toBe('V4/2/V');
    expect(rn('A7/C♯', 'C', 'major')).toBe('V6/5/ii');
    expect(rn('E', 'C', 'major')).toBe('V/vi');
    expect(rn('C7', 'C', 'major')).toBe('V7/IV');
    expect(rn('F♯°7', 'C', 'major')).toBe('vii°7/V');
    expect(rn('F♯ø7/A', 'C', 'major')).toBe('viiø6/5/V');
    expect(rn('G♯°', 'C', 'major')).toBe('vii°/vi');
    expect(rn('D', 'g', 'minor')).toBe('V');
    expect(rn('A', 'g', 'minor')).toBe('V/V');
  });

  it('keeps the diatonic name first, with the secondary reading among the others', () => {
    expect(rn('F7', 'C', 'minor')).toBe('IV7');
    expect(secondaryReadings(parseChordSymbol('F7'), key('C', 'minor')).map((a) => a.text)).toEqual(
      ['V7/VII'],
    );
    expect(romanNumeral(parseChordSymbol('D7'), C)).toMatchObject({
      numeral: 'V',
      applied: 'V',
      degree: 2,
      figures: ['7'],
    });
  });

  it('names a dim7 played on a keyboard as the secondary chord the key suggests', () => {
    const [played] = identifyChord([66, 69, 72, 75], C);
    expect(played && romanNumeral(played, C)?.text).toBe('vii°7/V');
  });
});

describe('mode mixture in major (book ch. 19; ♭VII for ch. 9.6)', () => {
  it('names chords borrowed from the parallel minor, with ♭ for lowered roots', () => {
    expect(
      ['B♭', 'Fm', 'A♭', 'E♭', 'D°', 'Dø7', 'Cm', 'Gm'].map((s) => rn(s, 'C', 'major')),
    ).toEqual(['♭VII', 'iv', '♭VI', '♭III', 'ii°', 'iiø7', 'i', 'v']);
    expect(romanNumeral(parseChordSymbol('B♭'), key('C', 'major'))?.chromatic).toBe('mixture');
    expect(rn('A♭/C', 'C', 'major')).toBe('♭VI6');
  });

  it('prefers a secondary reading, and borrows nothing in minor yet', () => {
    expect(rn('E', 'C', 'major')).toBe('V/vi');
    expect(rn('F♯', 'C', 'major')).toBeNull();
    expect(rn('C', 'C', 'minor')).toBe('V/iv');
  });

  it('reads borrowed numerals back', () => {
    const C = key('C', 'major');
    expect(
      ['♭VII', 'iv', '♭VI', '♭III', 'ii°', 'bVI'].map((t) => parseRoman(t, C)?.symbol),
    ).toEqual(['B♭', 'Fm', 'A♭', 'E♭', 'D°', 'A♭']);
  });
});

describe('parseRoman', () => {
  const C = key('C', 'major');
  const symbol = (text: string, k = C) => parseRoman(text, k)?.symbol ?? null;

  it('reads diatonic numerals with figures, in either spelling', () => {
    expect(symbol('I')).toBe('C');
    expect(symbol('ii6')).toBe('Dm/F');
    expect(symbol('V6/5')).toBe('G7/B');
    expect(symbol('V65')).toBe('G7/B');
    expect(symbol('V4/2')).toBe('G7/F');
    expect(symbol('V2')).toBe('G7/F');
    expect(symbol('IM7')).toBe('Cmaj7');
    expect(symbol('viiø7')).toBe('Bø7');
    expect(symbol('viio6')).toBe('B°/D');
    expect(symbol('I6/4')).toBe('C/G');
  });

  it('reads minor keys: leading-tone chords on the raised 7̂, VII on the subtonic', () => {
    const c = key('C', 'minor');
    expect(symbol('V7', c)).toBe('G7');
    expect(symbol('vii°7', c)).toBe('B°7');
    expect(symbol('VII', c)).toBe('B♭');
    expect(symbol('VI', c)).toBe('A♭');
    expect(symbol('iv', c)).toBe('Fm');
    expect(symbol('♯vi°', c)).toBe('A°');
  });

  it('reads secondary chords, including figures and slashes together', () => {
    expect(symbol('V/V')).toBe('D');
    expect(symbol('V7/V')).toBe('D7');
    expect(symbol('V6/5/ii')).toBe('A7/C♯');
    expect(symbol('V65/ii')).toBe('A7/C♯');
    expect(symbol('vii°7/V')).toBe('F♯°7');
    expect(symbol('vii°4/3/V')).toBe('F♯°7/C');
    expect(symbol('V7/VII', key('C', 'minor'))).toBe('F7');
  });

  it('rejects what it cannot read, and targets that are not chords of the key', () => {
    expect(symbol('X')).toBeNull();
    expect(symbol('V6/3/1')).toBeNull();
    expect(symbol('IM')).toBeNull();
    expect(symbol('V/vii')).toBeNull();
    expect(symbol('V/I')).toBeNull();
    expect(symbol('V/II')).toBeNull();
  });

  it('round-trips every diatonic and secondary numeral through romanNumeral', () => {
    for (const k of [C, key('E♭', 'major'), key('f♯', 'minor')]) {
      const texts =
        k.mode === 'major'
          ? ['I', 'ii6', 'V7', 'V6/5', 'vi', 'IV6/4']
          : ['i', 'ii°6', 'V7', 'V6/5', 'VI', 'iv6/4', 'VII', 'vii°7'];
      for (const text of texts) {
        const chord = parseRoman(text, k);
        expect(chord && romanNumeral(chord, k)?.text).toBe(text);
      }
      for (const degree of tonicizableDegrees(k)) {
        const chord = secondaryChord(k, degree, 'V7', 1);
        const text = romanNumeral(chord, k)?.text ?? '';
        expect(parseRoman(text, k)?.symbol).toBe(chord.symbol);
      }
    }
  });
});

describe('mixture, the Neapolitan and augmented sixths (book ch. 19–21, M6b)', () => {
  const C = key('C', 'major');
  const c = key('C', 'minor');
  const played = (midis: number[], k = C) => {
    const [best] = identifyChord(midis, k);
    return best ? romanNumeral(best, k)?.text : undefined;
  };
  const written = (names: string[], k = C) => {
    const pitches = names.map((n, i) => ({ ...parsePitchName(n), octave: 3 + Math.floor(i / 2) }));
    const [best] = identifyChord(pitches, k);
    return best ? romanNumeral(best, k)?.text : undefined;
  };

  it('names a German sixth by sound, whatever the spelling (DECISIONS "M6b decisions")', () => {
    const a = key('A', 'minor');
    // Spelled as an augmented sixth, as a dominant seventh, as a chord symbol and played: all Ger+6.
    expect(written(['F', 'A', 'C', 'D♯'], a)).toBe('Ger+6');
    expect(written(['F', 'A', 'C', 'E♭'], a)).toBe('Ger+6');
    expect(romanNumeral(parseChordSymbol('F7'), a)?.text).toBe('Ger+6');
    expect(played([53, 57, 60, 63], a)).toBe('Ger+6');
    // Only the enharmonic German depends on spelling: ♯2̂ written, in major.
    expect(written(['A♭', 'C', 'D♯', 'F♯'])).toBe('EnGer+6');
    expect(written(['A♭', 'C', 'E♭', 'F♯'])).toBe('Ger+6');
  });

  it("names vii°7 in major as borrowed: minor's raised 7̂ is the major key's own", () => {
    expect(rn('B°7', 'C', 'major')).toBe('vii°7');
    expect(romanNumeral(parseChordSymbol('B°7'), C)?.chromatic).toBe('mixture');
    expect(rn('Dø7', 'C', 'major')).toBe('iiø7');
  });

  it('names a major triad on ♭2̂ the Neapolitan, N, in either mode and inversion', () => {
    expect(rn('D♭', 'C', 'minor')).toBe('N');
    expect(rn('D♭/F', 'C', 'minor')).toBe('N6');
    expect(rn('D♭/A♭', 'C', 'major')).toBe('N6/4');
    expect(rn('D♭m', 'C', 'minor')).toBeNull();
    expect(played([65, 68, 73], c)).toBe('N6');
  });

  it('reads each augmented sixth from written notes, and from played ones', () => {
    expect(written(['A♭', 'C', 'F♯'])).toBe('It+6');
    expect(written(['A♭', 'C', 'D', 'F♯'])).toBe('Fr+6');
    expect(written(['A♭', 'C', 'E♭', 'F♯'])).toBe('Ger+6');
    expect(written(['A♭', 'C', 'D♯', 'F♯'])).toBe('EnGer+6');
    // Played: A♭7 without its 5th, A♭7(♭5) and A♭7, the book's lead-sheet forms (§21.4).
    expect(played([56, 60, 66])).toBe('It+6');
    expect(played([56, 60, 62, 66])).toBe('Fr+6');
    expect(played([56, 60, 63, 66])).toBe('Ger+6');
    expect(played([56, 60, 63, 66], c)).toBe('Ger+6');
  });

  it('keeps EnGer+6 to major keys, and the same notes elsewhere unnamed', () => {
    expect(written(['A♭', 'C', 'D♯', 'F♯'], c)).not.toBe('EnGer+6');
    expect(parseRoman('EnGer+6', c)).toBeNull();
    expect(played([56, 60, 63, 66], key('G', 'major'))).toBeUndefined();
  });

  it('builds the chords from their labels, and names them back', () => {
    for (const k of [C, c, key('E', 'major'), key('F♯', 'minor')]) {
      for (const text of ['N', 'N6', 'N6/4', 'It+6', 'Fr+6', 'Ger+6', '♭VI', 'iv', 'vii°7']) {
        if (k.mode === 'minor' && ['♭VI', 'iv', 'vii°7'].includes(text)) continue;
        const chord = parseRoman(text, k);
        expect(chord && romanNumeral(chord, k)?.text, `${text} in ${k.tonic.letter}`).toBe(text);
      }
    }
    expect(parseRoman('Ger+6', C)?.tones.map((t) => t.letter + String(t.accidental))).toEqual([
      'A-1',
      'C0',
      'E-1',
      'F1',
    ]);
    expect(parseRoman('♭II6', c)?.symbol).toBe('D♭/F');
    expect(makeChord(parsePitchName('A♭'), 'fr6').symbol).toBe('A♭7(♭5)');
  });
});

describe('augmentedDominantReading (book §23, the augmented triad)', () => {
  it('names an augmented triad on 5̂ V+', () => {
    expect(rn('G+', 'C', 'major')).toBe('V+');
    expect(rn('E+', 'A', 'minor')).toBe('V+');
    const a = romanNumeral(parseChordSymbol('G+'), key('C', 'major'));
    expect(a?.chromatic).toBe('augmentedDominant');
  });

  it('leaves other augmented triads to the readings before it', () => {
    expect(rn('D+', 'C', 'major')).not.toBe('V+');
  });
});
