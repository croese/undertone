import { key } from './key';
import { parsePitch } from './pitch';
import { parseProgression, voiceAnalysed } from './progression';
import { parseRoman } from './roman';
import {
  checkVoiceLeading,
  type FourVoices,
  type RuleId,
  sixFourKind,
  type VoicedChord,
  voiceLeadingErrors,
} from './voiceLeading';

const C = key('C', 'major');
const a = key('A', 'minor');

/** "C3 G3 E4 C5" (bass first), optionally with its numeral in the key. */
function ch(notes: string, numeral?: string, k = C): VoicedChord {
  const voices = notes.split(' ').map(parsePitch) as unknown as FourVoices;
  if (!numeral) return { voices };
  const chord = parseRoman(numeral, k);
  if (!chord) throw new Error(`bad numeral ${numeral}`);
  return { voices, chord };
}

const rules = (chords: VoicedChord[], k = C) => checkVoiceLeading(chords, k).map((v) => v.rule);
const only = (chords: VoicedChord[], rule: RuleId, k = C) =>
  checkVoiceLeading(chords, k).filter((v) => v.rule === rule);

describe('a good progression', () => {
  it('passes I–IV–V–I with no errors or warnings (book §26.7)', () => {
    const prog = [
      ch('C3 G3 E4 C5', 'I'),
      ch('F2 A3 F4 C5', 'IV'),
      ch('G2 G3 D4 B4', 'V'),
      ch('C3 G3 E4 C5', 'I'),
    ];
    // IV → V: the upper voices fall while the bass rises; V → I: B4 rises to C5.
    expect(checkVoiceLeading(prog, C)).toEqual([]);
  });

  it('passes V7–I with the leading tone falling to 5̂ in an inner voice (§27.3)', () => {
    const prog = [ch('G2 B3 F4 D5', 'V7'), ch('C3 G3 E4 C5', 'I')];
    expect(voiceLeadingErrors(checkVoiceLeading(prog, C))).toEqual([]);
    expect(rules(prog)).not.toContain('leadingToneInner');
  });

  it('identifies the chords itself when no numerals are given', () => {
    const prog = [ch('G2 B3 F4 D5'), ch('C3 G3 E4 C5')];
    expect(voiceLeadingErrors(checkVoiceLeading(prog, C))).toEqual([]);
  });
});

describe('parallels (book §26.3)', () => {
  it('finds parallel 5ths and octaves, naming the voices and notes', () => {
    const v = checkVoiceLeading([ch('C3 G3 E4 C5', 'I'), ch('D3 A3 F4 D5', 'ii')], C);
    const fifths = v.find((x) => x.rule === 'parallelFifths');
    expect(fifths).toMatchObject({
      chord: 1,
      from: 0,
      severity: 'error',
      voices: ['bass', 'tenor'],
    });
    expect(fifths?.message).toBe(
      'Parallel 5ths between the bass and tenor from chord 1 to chord 2 (C3–G3 to D3–A3). Move one of the voices another way.',
    );
    expect(v.find((x) => x.rule === 'parallelOctaves')?.voices).toEqual(['bass', 'soprano']);
  });

  it('finds 5ths in contrary motion too', () => {
    // Bass C3 → G2 (down), soprano G4 → D5 (up): a 12th, then a 19th, both 5ths.
    const v = only([ch('C3 C4 E4 G4', 'I'), ch('G2 B3 D4 D5', 'V')], 'parallelFifths');
    expect(v[0]?.message).toContain('Consecutive 5ths between the bass and soprano');
    expect(v[0]?.message).toContain('in contrary motion');
  });

  it('ignores a held voice (oblique motion) and perfect 4ths', () => {
    expect(only([ch('C3 G3 E4 C5', 'I'), ch('C3 A3 F4 C5', 'IV6/4')], 'parallelOctaves')).toEqual(
      [],
    );
    // Parallel 4ths between the alto and soprano (G4–C5 to A4–D5) are fine; the tenor and alto's 5ths aren't.
    const v = checkVoiceLeading([ch('E3 C4 G4 C5', 'I6'), ch('F3 D4 A4 D5', 'ii6')], C);
    expect(v.filter((x) => x.rule === 'parallelFifths').map((x) => x.voices)).toEqual([
      ['tenor', 'alto'],
    ]);
  });

  it('warns of a hidden octave in the outer voices with a leaping soprano', () => {
    const v = only([ch('F2 C4 F4 A4', 'IV'), ch('C3 C4 E4 C5', 'I')], 'hidden');
    expect(v).toHaveLength(1);
    expect(v[0]?.severity).toBe('warning');
  });

  it('warns of a diminished 5th opening to a perfect 5th with the bass', () => {
    // B2–F4 (a diminished 12th) to C3–G4 (a perfect 12th).
    const v = only([ch('B2 D4 F4 B4'), ch('C3 E4 G4 C5', 'I')], 'unequalFifths');
    expect(v).toHaveLength(1);
  });
});

describe('ranges, spacing, crossing and overlap (§26.4, §26.6)', () => {
  it('flags a soprano above G5 and a bass below E2', () => {
    const v = only([ch('D2 A3 F♯4 A5')], 'range');
    expect(v.map((x) => x.voices[0])).toEqual(['bass', 'soprano']);
    expect(v[1]?.message).toBe("In chord 1, the soprano's A5 is above its range (C4–G5).");
  });

  it('flags more than an octave between the upper voices, and warns of a wide tenor–bass gap', () => {
    expect(rules([ch('C3 G3 C5 E5', 'I')])).toContain('spacing');
    expect(rules([ch('C2 G4 C5 E5', 'I')])).toContain('bassSpacing');
  });

  it('flags crossing voices, and warns of overlap', () => {
    expect(only([ch('C3 E4 C4 G4', 'I')], 'crossing')[0]?.voices).toEqual(['tenor', 'alto']);
    // The tenor moves up to D4, above the alto's last note (C4).
    expect(rules([ch('C3 G3 C4 E4', 'I'), ch('G2 D4 D4 B4', 'V')])).toContain('overlap');
  });
});

describe('melody (§26.5)', () => {
  it('allows a chromatic half step in one voice (G to G♯)', () => {
    expect(rules([ch('C3 G3 E4 C5', 'I'), ch('E3 G♯3 D4 B4', 'V6/5/vi')])).not.toContain(
      'augmentedMelodic',
    );
  });

  it('flags an augmented 2nd in minor', () => {
    const v = only([ch('D3 F3 A3 D4', 'iv', a), ch('E3 G♯3 B3 E4', 'V', a)], 'augmentedMelodic', a);
    expect(v[0]?.message).toContain('augmented 2nd');
  });

  it('warns of a leap of a 7th', () => {
    expect(rules([ch('C3 G3 E4 C5', 'I'), ch('F3 A3 F4 B♭5')])).toContain('largeLeap');
  });
});

describe('chord members and doubling (§26.7–26.12)', () => {
  it('flags a missing 3rd, and a missing 5th outside root position', () => {
    expect(rules([ch('C3 G3 C4 G4', 'I')])).toContain('incomplete');
    expect(rules([ch('E3 C4 E4 C5', 'I6')])).toContain('omittedFifth');
    expect(rules([ch('C3 C4 E4 C5', 'I')])).not.toContain('omittedFifth');
  });

  it('flags a note outside the chord', () => {
    expect(only([ch('C3 G3 E4 D5', 'I')], 'chordTones')[0]?.voices).toEqual(['soprano']);
  });

  it('flags a doubled leading tone, and a doubled 7th', () => {
    expect(only([ch('B2 D4 G4 B4', 'V6')], 'doubledLeadingTone')).toHaveLength(1);
    expect(only([ch('G2 F3 B3 F4', 'V7')], 'doubledSeventh')).toHaveLength(1);
  });

  it('gives doubling advice by inversion', () => {
    expect(only([ch('C3 E3 G3 E4', 'I')], 'doubling')[0]?.message).toContain(
      'usually doubles its root',
    );
    expect(only([ch('E3 C4 G4 E5', 'I6')], 'doubling')[0]?.message).toContain('root or 5th');
    expect(only([ch('B2 D4 F4 D5', 'vii°6')], 'doubling')).toEqual([]);
    expect(only([ch('G2 C4 E4 C5', 'I6/4')], 'doubling')[0]?.message).toContain('doubles its bass');
  });

  it('lets vi double its 3rd after V (the deceptive progression, §26.7)', () => {
    const prog = [ch('G2 D4 G4 B4', 'V'), ch('A2 C4 E4 C5', 'vi')];
    expect(only(prog, 'doubling')).toEqual([]);
  });
});

describe('tendency tones (§26.5, §27.1–27.3)', () => {
  it('flags a leading tone in the soprano that does not rise', () => {
    const v = only([ch('G2 D4 G4 B4', 'V'), ch('C3 E4 G4 G4', 'I')], 'leadingTone');
    expect(v[0]?.message).toBe(
      "The leading tone in the soprano (B4) doesn't rise to C5 from chord 1 to chord 2. In the bass or soprano it resolves up by half step.",
    );
  });

  it('lets the leading tone fall a chromatic half step to the next 7th, in the soprano (V7/V–V7)', () => {
    const prog = [ch('D3 A3 C4 F♯4', 'V7/V'), ch('G2 G3 B3 F4', 'V7')];
    expect(only(prog, 'leadingTone')).toEqual([]);
    expect(voiceLeadingErrors(checkVoiceLeading(prog, C))).toEqual([]);
    // Not to a note that isn't the 7th: F♯ to E still leaves the leading tone hanging.
    expect(only([ch('D3 A3 C4 F♯4', 'V7/V'), ch('G2 G3 B3 E4')], 'leadingTone')).toHaveLength(1);
  });

  it('… and in the bass (V⁶₅/V–V⁴₂)', () => {
    const prog = [ch('F♯2 A3 D4 C5', 'V65/V'), ch('F2 G3 D4 B4', 'V42')];
    expect(only(prog, 'leadingTone')).toEqual([]);
    expect(voiceLeadingErrors(checkVoiceLeading(prog, C))).toEqual([]);
  });

  it('flags a 7th that rises or leaps', () => {
    const v = only([ch('G2 B3 F4 D5', 'V7'), ch('C3 C4 G4 E5', 'I')], 'seventh');
    expect(v[0]?.message).toContain('The 7th of V7 in the alto (F4) rises to G4');
  });

  it('lets the 7th of V⁴₃ rise with the bass into I⁶ (§27.1)', () => {
    const prog = [ch('D3 B3 F4 G4', 'V4/3'), ch('E3 C4 G4 C5', 'I6')];
    expect(rules(prog)).not.toContain('seventh');
  });

  it('lets the 7th of ii7 be held into I⁶₄', () => {
    const prog = [ch('D3 C4 F4 A4', 'ii7'), ch('G2 C4 E4 G4', 'I6/4')];
    expect(rules(prog)).not.toContain('seventh');
  });
});

describe('six-four chords (§26.11)', () => {
  const at = (notes: string, numeral: string) => {
    const c = ch(notes, numeral);
    if (!c.chord) throw new Error('no chord');
    return { bass: c.voices[0], chord: c.chord, analysis: null };
  };

  it('names the four kinds', () => {
    const I64 = at('G2 C4 E4 G4', 'I6/4');
    const V = { ...at('G2 B3 D4 G4', 'V'), analysis: { degree: 5 } as never };
    expect(sixFourKind(at('A2 C4 F4 A4', 'IV6'), I64, V)).toBe('cadential');
    expect(
      sixFourKind(at('C3 C4 E4 G4', 'I'), at('C3 C4 F4 A4', 'IV6/4'), at('C3 C4 E4 G4', 'I')),
    ).toBe('pedal');
    expect(
      sixFourKind(at('C3 C4 E4 G4', 'I'), at('D3 B3 D4 G4', 'V6/4'), at('E3 C4 E4 G4', 'I6')),
    ).toBe('passing');
    expect(sixFourKind(at('C3 C4 E4 G4', 'I'), at('G2 C4 E4 G4', 'I6/4'), undefined)).toBe(
      'arpeggiated',
    );
  });

  it('warns of a six-four chord that is none of them', () => {
    const prog = [ch('F3 C4 F4 A4', 'IV'), ch('G3 C4 E4 C5', 'I6/4'), ch('A2 C4 E4 A4', 'vi')];
    expect(rules(prog)).toContain('sixFour');
  });
});

describe('chromatic chords (book ch. 29)', () => {
  it("flags the Neapolitan's ♭2̂ rising, not falling (§29.3)", () => {
    // N⁶ in C: F–A♭–D♭. D♭5 falls to B4 in V: fine; rising to D5 is the error.
    const good = [ch('F2 A♭3 F4 D♭5', 'N6'), ch('G2 G3 D4 B4', 'V')];
    expect(only(good, 'chromaticTendency')).toEqual([]);
    const bad = [ch('F2 A♭3 F4 D♭5', 'N6'), ch('G2 G3 B3 D5', 'V')];
    expect(only(bad, 'chromaticTendency')).toMatchObject([{ voices: ['soprano'], chord: 1 }]);
  });

  it('wants N⁶ to double its bass (§29.3)', () => {
    const doublesBass = [ch('F2 A♭3 F4 D♭5', 'N6'), ch('G2 G3 D4 B4', 'V')];
    expect(only(doublesBass, 'doubling')).toEqual([]);
    const doublesRoot = [ch('F2 D♭4 A♭4 D♭5', 'N6'), ch('G2 B3 G4 B4', 'V')];
    expect(only(doublesRoot, 'doubling')[0]?.message).toMatch(/doubles its bass, 4̂/);
  });

  it("resolves an augmented sixth's ♯4̂ up and ♭6̂ down to 5̂ (§29.4)", () => {
    // Ger+6 in C: A♭–C–E♭–F♯ (bass A♭), to I⁶₄ and V.
    const good = [ch('A♭2 C4 E♭4 F♯4', 'Ger+6'), ch('G2 C4 E4 G4', 'I6/4'), ch('G2 B3 D4 G4', 'V')];
    expect(only(good, 'chromaticTendency')).toEqual([]);
    const sharpFalls = [ch('A♭2 C4 E♭4 F♯4', 'Ger+6'), ch('G2 C4 E4 E4', 'I6/4')];
    expect(only(sharpFalls, 'chromaticTendency')).toMatchObject([{ voices: ['soprano'] }]);
  });

  it('lets ♯4̂ fall to ♮4̂ when the augmented sixth goes to V7 (§29.4)', () => {
    // It+6 in C: A♭–C–F♯; to V7, F♯ falls to F, the 7th.
    const prog = [ch('A♭2 C4 F♯4 C5', 'It+6'), ch('G2 B3 F4 D5', 'V7')];
    expect(only(prog, 'chromaticTendency')).toEqual([]);
  });

  it("warns when a borrowed ♭6̂ could fall but doesn't (§29.2)", () => {
    const falls = [ch('F2 A♭3 C4 F4', 'iv'), ch('G2 G3 B3 D4', 'V')];
    expect(only(falls, 'mixtureSixth')).toEqual([]);
    const rises = [ch('F2 A♭3 C4 F4', 'iv'), ch('G2 B3 D4 G4', 'V')];
    expect(only(rises, 'mixtureSixth')).toMatchObject([{ severity: 'warning', voices: ['tenor'] }]);
  });
});

describe("the app's own voicings pass the checker (M7)", () => {
  const MAJOR = [
    'I IV V I',
    'I vi ii6 V7 I',
    'I ii6 I6/4 V7 I',
    'I V6 I',
    'I vii°6 I6',
    'I vii° I',
    'I IV6/4 I',
    'I V6/4 I6',
    'I vi IV V',
    'I V vi IV',
    'I IV vii° iii vi ii V I',
    'I V7/V V',
    'I V6/5/ii ii V7 I',
    'I vii°7 I',
    'I ii7 V7 I',
    'I V4/3 I6',
    'I V4/2 I6',
    'I iii vi ii V I',
    'I vi V/V V',
    // Chapter 29 (M7b): secondary, borrowed, Neapolitan and augmented sixth chords.
    'I vii°7/V V I',
    'I V6/5/V V7 I',
    'I iv I',
    'I iv6 V I',
    'I ii°6 V7 I',
    'I ♭VI iv V I',
    'I V ♭VI',
    'I N6 V I',
    'I N6 I6/4 V7 I',
    'I It+6 V I',
    'I Ger+6 I6/4 V I',
    'I Fr+6 V7 I',
  ];
  const MINOR = [
    'i iv V i',
    'i iv6 V7 i',
    'i VI iv V i',
    'i ii°6 V7 i',
    'i vii°7 i',
    'i iv vii°7 i',
    'i N6 V i',
    'i N6 V7 i',
    'i It+6 V i',
    'i Fr+6 V i',
    'i Ger+6 i6/4 V i',
    'i V7/iv iv V i',
    'i vii°7/V V i',
    'i VI ii°6 i6/4 V7 i',
  ];

  it('voiceAnalysed never doubles the leading tone, leaves a 7th unresolved or moves in parallels', () => {
    const problems: string[] = [];
    for (const [progressions, mode] of [
      [MAJOR, 'major'],
      [MINOR, 'minor'],
    ] as const) {
      for (const tonic of ['C', 'D', 'E♭', 'A', 'F', 'B♭']) {
        const k = key(tonic, mode);
        for (const text of progressions) {
          const p = parseProgression(text, k);
          if (!p.ok) throw new Error(`${text}: ${p.error}`);
          const voiced = voiceAnalysed(p.chords);
          const chords = p.chords.map((c, i) => ({
            voices: voiced[i] as unknown as FourVoices,
            chord: c.chord,
            analysis: c.analysis,
          }));
          for (const v of voiceLeadingErrors(checkVoiceLeading(chords, k))) {
            problems.push(`${tonic} ${mode} ${text}: ${v.message}`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
