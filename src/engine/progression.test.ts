import { key, type KeyContext } from './key';
import {
  circleOfFifths,
  flowchartIssue,
  harmonicFunction,
  isCadentialSixFour,
  parseProgression,
  progressionPalette,
} from './progression';
import { parseRoman, romanNumeral } from './roman';

const C = key('C', 'major');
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
      'Borrowed from minor': ['iv', '♭III', '♭VI', '♭VII'],
    });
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
