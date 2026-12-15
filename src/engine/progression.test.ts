import { allKeys, formatKey, key, type KeyContext, keyLabel, parseKeyId } from './key';
import { pivotChords, pivotModulation } from './modulation';
import { formatPitchName, type Pitch, pitchToMidi, samePitchName } from './pitch';
import { parallelPerfects, voiceProgression } from './voicing';
import {
  circleOfFifths,
  flowchartIssue,
  formatProgression,
  harmonicFunction,
  isCadentialSixFour,
  parseProgression,
  progressionPalette,
  voiceAnalysed,
} from './progression';
import { parseRoman, romanNumeral } from './roman';

const must = <T>(x: T | undefined): T => {
  if (x === undefined) throw new Error('missing');
  return x;
};
const C = key('C', 'major');
const aMinor = key('A', 'minor');
const a = (text: string, k = C) => {
  const chord = parseRoman(text, k);
  const analysis = chord && romanNumeral(chord, k);
  if (!analysis) throw new Error(`no analysis for ${text}`);
  return analysis;
};

describe('harmonicFunction (book §9.4)', () => {
  it('sorts the diatonic chords into four functions', () => {
    const fn = (t: string) => harmonicFunction(a(t));
    expect(['I', 'I6', 'iii', 'vi', 'IV', 'ii6', 'V7', 'vii°6'].map(fn)).toEqual([
      'tonic',
      'tonic',
      'tonicProlongation',
      'tonicProlongation',
      'predominant',
      'predominant',
      'dominant',
      'dominant',
    ]);
  });

  it('works by degree in minor, and leaves the subtonic VII out', () => {
    const c = key('C', 'minor');
    expect(harmonicFunction(a('iv', c))).toBe('predominant');
    expect(harmonicFunction(a('VI', c))).toBe('tonicProlongation');
    expect(harmonicFunction(a('vii°7', c))).toBe('dominant');
    expect(harmonicFunction(a('VII', c))).toBeNull();
    // In the minor flowchart VII goes to III.
    expect(flowchartIssue(a('VII', c), a('III', c))).toBeNull();
    expect(flowchartIssue(a('VII', c), a('i', c))).toBe(
      'In the minor flowchart, VII leads to III.',
    );
  });

  it('calls a cadential six-four before V dominant, and secondary chords dominant', () => {
    expect(isCadentialSixFour(a('I6/4'))).toBe(true);
    expect(harmonicFunction(a('I6/4'), a('V'))).toBe('dominant');
    expect(harmonicFunction(a('I6/4'), a('IV'))).toBe('tonic');
    expect(harmonicFunction(a('V7/V'))).toBe('dominant');
  });
});

describe('flowchartIssue', () => {
  const issue = (from: string, to: string) => flowchartIssue(a(from), a(to));

  it('accepts the usual moves and the two named exceptions', () => {
    for (const [from, to] of [
      ['I', 'vi'],
      ['vi', 'ii6'],
      ['ii6', 'V'],
      ['IV', 'V'],
      ['IV', 'I'],
      ['V', 'vi'],
      ['V7', 'I'],
      ['iii', 'vi'],
      ['ii', 'I6/4'],
      ['I6/4', 'V'],
      ['V', 'V7'],
      ['ii', 'V7/V'],
      ['V7/V', 'V'],
      ['vii°6', 'I'],
    ]) {
      expect(issue(from as string, to as string), `${String(from)} → ${String(to)}`).toBeNull();
    }
  });

  it('explains moves against the flow', () => {
    expect(issue('V', 'IV')).toMatch(
      /V → IV goes against the usual flow \(dominant → pre-dominant\)/,
    );
    expect(issue('ii', 'vi')).not.toBeNull();
    expect(issue('V7/V', 'I')).toBe('V7/V usually resolves to V.');
    expect(issue('I6/4', 'I')).toBe('The cadential I6/4 goes to V.');
  });

  it('leads the Neapolitan and augmented sixths to V, as chromatic pre-dominants (§21.8)', () => {
    const m = (from: string, to: string) => flowchartIssue(a(from, aMinor), a(to, aMinor));
    for (const [from, to] of [
      ['i', 'N6'],
      ['iv6', 'Ger+6'],
      ['N6', 'V'],
      ['N6', 'i6/4'],
      ['N6', 'vii°7/V'],
      ['Ger+6', 'i6/4'],
      ['It+6', 'V7'],
      ['N6', 'Ger+6'],
    ]) {
      expect(m(from as string, to as string), `${String(from)} → ${String(to)}`).toBeNull();
    }
    expect(m('N6', 'i')).toBe('N6 leads to V (or the cadential I6/4).');
    expect(m('V', 'Ger+6')).toBe(
      'V → Ger+6 goes against the usual flow (dominant → pre-dominant).',
    );
    expect(harmonicFunction(a('Fr+6', aMinor))).toBe('predominant');
    expect(harmonicFunction(a('N6', aMinor))).toBe('predominant');
  });

  it('lets a secondary chord reach V through the cadential six-four', () => {
    expect(issue('V7/V', 'I6/4')).toBeNull();
    expect(issue('vii°7/V', 'I6/4')).toBeNull();
    expect(issue('V7/ii', 'I6/4')).toBe('V7/ii usually resolves to ii.');
  });

  it('follows a chain of secondary dominants by falling fifths', () => {
    for (const [from, to] of [
      ['V7/vi', 'V7/ii'],
      ['V7/ii', 'V7/V'],
      ['V7/iii', 'V7/vi'],
      ['V7/ii', 'vii°7/V'],
    ]) {
      expect(issue(from as string, to as string), `${String(from)} → ${String(to)}`).toBeNull();
    }
    expect(issue('V7/V', 'V7/ii')).toBe('V7/V usually resolves to V.');
    expect(issue('vii°7/ii', 'V7/V')).toBe('vii°7/ii usually resolves to ii.');
    expect(issue('V7/vi', 'V7/V')).toBe('V7/vi usually resolves to vi.');
  });
});

describe('circleOfFifths (book §9.1)', () => {
  it('runs through every degree by falling fifths', () => {
    expect(circleOfFifths(C).map((c) => c.symbol)).toEqual([
      'C',
      'F',
      'B°',
      'Em',
      'Am',
      'Dm',
      'G',
      'C',
    ]);
  });
});

describe('parseProgression', () => {
  it('reads numerals separated by spaces, dashes or bar lines, with lengths', () => {
    const p = parseProgression('I vi | ii6–V7:2 - I:4', C);
    expect(p.ok && p.chords.map((c) => [c.analysis.text, c.beats])).toEqual([
      ['I', 1],
      ['vi', 1],
      ['ii6', 1],
      ['V7', 2],
      ['I', 4],
    ]);
  });

  it('reads secondary chords', () => {
    const p = parseProgression('I V7/V V I', C);
    expect(p.ok && p.chords.map((c) => c.chord.symbol)).toEqual(['C', 'D7', 'G', 'C']);
  });

  it('reads a major tonic at the end of a minor progression as the Picardy third (§19.5)', () => {
    const p = parseProgression('i iv V I', aMinor);
    expect(p.ok && p.chords.map((c) => c.analysis.text)).toEqual(['i', 'iv', 'V', 'I']);
    const q = parseProgression('i I iv V i', aMinor);
    expect(q.ok && q.chords[1]?.analysis.text).toBe('V/iv');
  });

  it('says why a numeral it can build has no name', () => {
    const result = parseProgression('I viiø7/ii V', C);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        '"viiø7/ii": viiø7 only goes to a major chord (book 18.1). Try vii°7/ii.',
      );
      expect(result.index).toBe(1);
    }
  });

  it('says which chord it could not read', () => {
    expect(parseProgression('I IV X V', C)).toEqual({
      ok: false,
      error: '"X" isn’t a Roman numeral this app knows.'.replace('’', "'"),
      index: 2,
    });
    expect(parseProgression('I:0', C)).toMatchObject({ ok: false, index: 0 });
  });
});

describe('parseProgression with key changes (M6c, book ch. 22)', () => {
  it('puts the chords after a key label in that key', () => {
    const p = parseProgression('C: I IV G: ii V7 I', C);
    expect(
      p.ok && p.chords.map((c) => [c.analysis.text, c.chord.symbol, formatKey(c.key)]),
    ).toEqual([
      ['I', 'C', 'C major'],
      ['IV', 'F', 'C major'],
      ['ii', 'Am', 'G major'],
      ['V7', 'D7', 'G major'],
      ['I', 'G', 'G major'],
    ]);
  });

  it('reads a label glued to its first chord, and a minor key in lower case', () => {
    const p = parseProgression('I a:iv V7 i', C);
    expect(p.ok && p.chords.map((c) => c.chord.symbol)).toEqual(['C', 'Dm', 'E7', 'Am']);
  });

  it('reads a pivot written old=new right after the label (§22.4)', () => {
    const p = parseProgression('C: I G: vi=ii V7 I', C);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const pivot = p.chords[1];
    expect(pivot?.analysis.text).toBe('ii');
    expect(pivot?.pivot?.text).toBe('vi');
    expect(pivot?.pivot && formatKey(pivot.pivot.key)).toBe('C major');
    expect(p.chords.filter((c) => c.pivot)).toHaveLength(1);
  });

  it('reads an enharmonic pivot: the same sound spelled two ways (§23.2)', () => {
    const p = parseProgression('C: I D♭: Ger+6=V7 I', C);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.chords[1]?.chord.symbol).toBe('A♭7');
    expect(p.chords[1]?.pivot?.chord.tones.map(formatPitchName)).toEqual(['A♭', 'C', 'E♭', 'F♯']);
  });

  it('says what is wrong with a key label or a pivot', () => {
    expect(parseProgression('I H: V', C)).toMatchObject({ ok: false, index: 1 });
    expect(parseProgression('I vi=ii V', C)).toMatchObject({
      ok: false,
      error:
        '"vi=ii": a pivot (old=new) goes right after the new key\'s label, as in "C: I G: vi=ii V7 I".',
    });
    // Spelled the same in both keys, a pivot is one chord: the same inversion too (review of M6c).
    const inversions = parseProgression('C: I G: vi=ii6 V7 I', C);
    expect(inversions).toMatchObject({ ok: false, index: 3 });
    if (!inversions.ok) expect(inversions.error).toContain('write the same inversion in both keys');
    expect(parseProgression('C: I G: vi6=ii6 V7 I', C).ok).toBe(true);
    const notSame = parseProgression('C: I G: IV=ii V7 I', C);
    expect(notSame).toMatchObject({ ok: false, index: 3 });
    if (!notSame.ok) expect(notSame.error).toContain('A pivot is one chord in both keys');
  });

  it('keeps reading a length after a chord, not a key', () => {
    const p = parseProgression('I:2 V7:1 I:4', C);
    expect(p.ok && p.chords.map((c) => c.beats)).toEqual([2, 1, 4]);
  });
});

describe('progressionPalette', () => {
  const a = key('A', 'minor');
  const texts = (key: KeyContext) =>
    Object.fromEntries(progressionPalette(key).map((g) => [g.name, g.chords.map((c) => c.text)]));

  it('offers the diatonic, secondary and borrowed chords of a major key', () => {
    expect(texts(C)).toEqual({
      Triads: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
      'Seventh chords': ['ii7', 'V7', 'viiø7'],
      Inversions: ['I6', 'ii6', 'IV6', 'I6/4', 'V6/5', 'V4/2'],
      'Secondary dominants': ['V7/ii', 'V7/iii', 'V7/IV', 'V7/V', 'V7/vi'],
      'Secondary leading-tone chords': ['vii°7/ii', 'vii°7/iii', 'vii°7/IV', 'vii°7/V', 'vii°7/vi'],
      'Neapolitan and augmented sixths': ['N6', 'It+6', 'Fr+6', 'Ger+6', 'EnGer+6'],
      'Borrowed from minor': ['iv', 'ii°', 'iiø7', '♭III', '♭VI', '♭VII', 'vii°7'],
    });
    expect(texts(a)['Neapolitan and augmented sixths']).toEqual(['N6', 'It+6', 'Fr+6', 'Ger+6']);
  });

  it('adds the subtonic in minor and leaves out secondary chords that are diatonic', () => {
    const t = texts(a);
    expect(t.Triads).toEqual(['i', 'ii°', 'III', 'iv', 'V', 'VI', 'vii°', 'VII']);
    // V7/III is the diatonic VII7, so it isn't offered as a secondary dominant.
    expect(t['Secondary dominants']).not.toContain('V7/III');
    expect(t['Borrowed from minor']).toBeUndefined();
  });

  it('writes every chord so that it reads back as itself', () => {
    for (const k of [C, a, key('E♭', 'major'), key('F♯', 'minor')]) {
      for (const g of progressionPalette(k)) {
        for (const c of g.chords) {
          const parsed = parseProgression(c.text, k);
          expect(parsed.ok && parsed.chords[0]?.analysis.text, c.text).toBe(c.text);
        }
      }
    }
  });
});

describe('voiceAnalysed (chromatic chords with their tendency tones)', () => {
  const voiced = (text: string, k: KeyContext) => {
    const p = parseProgression(text, k);
    if (!p.ok) throw new Error(p.error);
    return { chords: p.chords, v: voiceAnalysed(p.chords) };
  };

  it.each([
    ['i iv6 Ger+6 i6/4 V i', 'C-minor'],
    ['i It+6 V i', 'C-minor'],
    ['i Fr+6 V i', 'G-minor'],
    ['I EnGer+6 I6/4 V I', 'C-major'],
    ['I Ger+6 I6/4 V7 I', 'E♭-major'],
  ])('resolves %s (%s): ♯4̂ up and ♭6̂ down to 5̂, without parallels', (text, id) => {
    const k = parseKeyId(id);
    const { chords, v } = voiced(text, k);
    const at = chords.findIndex((c) => c.analysis.chromatic === 'augmentedSixth');
    const [from = [], to = []] = [v[at], v[at + 1]];
    const sixth = must(chords[at]).chord;
    from.forEach((p, i) => {
      const move = pitchToMidi(to[i] as Pitch) - pitchToMidi(p);
      if (samePitchName(p, sixth.tones[0] as Pitch)) expect(move).toBe(-1);
      if (samePitchName(p, sixth.tones[sixth.tones.length - 1] as Pitch)) expect(move).toBe(1);
    });
    for (let i = 1; i < v.length; i++) {
      expect(parallelPerfects(must(v[i - 1]).map(pitchToMidi), must(v[i]).map(pitchToMidi))).toBe(
        0,
      );
    }
  });

  it('never moves ♭2̂ up to ♮2̂ in an upper voice, in any key, position or continuation', () => {
    const rises: string[] = [];
    for (const mode of ['major', 'minor'] as const) {
      for (const k of allKeys(mode)) {
        const I = mode === 'major' ? 'I' : 'i';
        for (const n of ['N', 'N6', 'N6/4']) {
          for (const after of ['V', 'V7', `${I}6/4 V`, 'vii°7/V V']) {
            const text = `${I} ${n} ${after} ${I}`;
            const { chords, v } = voiced(text, k);
            const flat2 = must(chords[1]).chord.root;
            must(v[1]).forEach((p, i) => {
              const q = must(v[2])[i] as Pitch;
              if (
                i > 0 &&
                samePitchName(p, flat2) &&
                q.letter === p.letter &&
                pitchToMidi(q) > pitchToMidi(p)
              ) {
                rises.push(`${formatKey(k)}: ${text}`);
              }
            });
          }
        }
      }
    }
    expect(rises).toEqual([]);
  });

  it('doubles the bass of N6, and leaves diatonic progressions voiced as before', () => {
    const { v } = voiced('i N6 V i', key('A', 'minor'));
    expect(must(v[1]).filter((p) => p.letter === 'D')).toHaveLength(2);
    const p = parseProgression('I IV V I', C);
    if (!p.ok) throw new Error(p.error);
    expect(voiceAnalysed(p.chords)).toEqual(voiceProgression(p.chords.map((c) => c.chord)));
  });
});

describe('formatProgression', () => {
  it('writes a parsed progression back, with its key labels and pivots', () => {
    for (const text of [
      'I vi ii6 V7:2 I',
      'C: I G: vi=ii V7 I',
      'C: I IV a: V7 i',
      'C: I D♭: Ger+6=V7 I:4',
    ]) {
      const p = parseProgression(text, C);
      expect(p.ok && formatProgression(p.chords, C)).toBe(text);
    }
  });

  it('keeps every chord in its key when one is removed', () => {
    const p = parseProgression('C: I G: vi=ii V7 I', C);
    if (!p.ok) throw new Error('did not parse');
    const without = formatProgression(
      p.chords.filter((_, i) => i !== 0),
      C,
    );
    // No chord of C is left, so the pivot loses its reading in C.
    expect(without).toBe('G: ii V7 I');
    const q = parseProgression(without, C);
    expect(q.ok && q.chords.map((c) => c.chord.symbol)).toEqual(['Am', 'D7', 'G']);
  });

  it('still reads after any one chord of a modulation is removed, in any Sandbox key (review of M6c)', () => {
    const pairs: [KeyContext, KeyContext][] = [
      [key('D', 'major'), key('A', 'major')],
      [key('C', 'major'), key('E', 'minor')],
      [key('A', 'minor'), key('C', 'major')],
      [key('C', 'major'), key('A♭', 'major')],
      [key('C', 'major'), key('D♭', 'major')],
    ];
    const sandboxKeys = [
      C,
      key('D', 'major'),
      key('A', 'major'),
      key('F♯', 'minor'),
      key('E♭', 'major'),
    ];
    for (const [from, to] of pairs) {
      for (const pivot of pivotChords(from, to, { enharmonic: true }).slice(0, 4)) {
        const text = pivotModulation(from, to, pivot);
        const p = parseProgression(text, from);
        expect(p.ok, text).toBe(true);
        if (!p.ok) continue;
        for (const sandbox of sandboxKeys) {
          for (let drop = 0; drop < p.chords.length; drop++) {
            const rest = p.chords.filter((_, i) => i !== drop);
            const written = formatProgression(rest, sandbox);
            const q = parseProgression(written, sandbox);
            expect(
              q.ok,
              `${text} without chord ${String(drop)} in ${keyLabel(sandbox)}: ${written}`,
            ).toBe(true);
            if (q.ok) {
              expect(q.chords.map((c) => c.chord.symbol)).toEqual(rest.map((c) => c.chord.symbol));
            }
          }
        }
      }
    }
  });
});
