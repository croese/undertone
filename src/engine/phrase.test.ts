import { describe, expect, it } from 'vitest';
import { key } from './key';
import { parseMelody } from './melody';
import { parseHarmony } from './nct';
import {
  aCadence,
  cadenceAt,
  classifyPhrases,
  conclusiveness,
  explainCadence,
  explainForm,
  phraseLetters,
  type PhraseInfo,
} from './phrase';

const C = key('C', 'major');
const a = key('A', 'minor');
const p = (opening: string, cadence: PhraseInfo['cadence']): PhraseInfo => ({ opening, cadence });

describe('cadences', () => {
  const at = (harmony: string, melody: string, k = C) =>
    cadenceAt(parseHarmony(harmony, k), parseMelody(melody), k);

  it('reads a PAC: V–I, both in root position, the tonic on top', () => {
    expect(at('ii6/h V/h I/w', 'F5/h D5/h C5/w')).toBe('pac');
    expect(at('iv/h V/h i/w', 'D5/h B4/h A4/w', a)).toBe('pac');
  });

  it('reads an IAC (book §13.1): the 3rd or 5th on top, an inverted chord, or vii°', () => {
    expect(at('IV/h V/h I/w', 'C5/h D5/h E5/w')).toBe('iac');
    expect(at('IV/h V6/h I/w', 'A4/h G4/h C5/w')).toBe('iac');
    expect(at('IV/h vii°6/h I/w', 'A4/h B4/h C5/w')).toBe('iac');
    expect(at('V7/h I6/h', 'F4/h E4/h')).toBe('iac');
  });

  it('reads half, plagal and deceptive cadences', () => {
    expect(at('I/h ii6/q V/q', 'E5/h F5/q D5/q')).toBe('hc');
    expect(at('IV/h I/h', 'C5/h C5/h')).toBe('pc');
    expect(at('V/h vi/h', 'D5/h C5/h')).toBe('dc');
    expect(at('V/h VI/h', 'B4/h C5/h', a)).toBe('dc');
  });

  it('reads nothing else as a cadence', () => {
    expect(at('I/h ii/h', 'C5/h D5/h')).toBeNull();
  });

  it('ranks how conclusive each is (book §13.3)', () => {
    expect(conclusiveness('pac')).toBeGreaterThan(conclusiveness('iac'));
    expect(conclusiveness('iac')).toBeGreaterThan(conclusiveness('hc'));
    expect(conclusiveness('pc')).toBe(conclusiveness('iac'));
    expect(conclusiveness('dc')).toBe(conclusiveness('hc'));
  });
});

describe('phrase letters', () => {
  it('gives a phrase that starts alike but ends differently a prime (book §13.3.5)', () => {
    expect(phraseLetters([p('x', 'hc'), p('x', 'pac')])).toEqual(['a', 'a′']);
    expect(phraseLetters([p('x', 'hc'), p('y', 'pac')])).toEqual(['a', 'b']);
    expect(phraseLetters([p('x', 'iac'), p('y', 'hc'), p('x', 'iac'), p('y', 'pac')])).toEqual([
      'a',
      'b',
      'a',
      'b′',
    ]);
    expect(phraseLetters([p('x', 'hc'), p('x', 'iac'), p('x', 'hc'), p('x', 'pac')])).toEqual([
      'a',
      'a′',
      'a',
      'a″',
    ]);
  });
});

describe('phrases in combination (book §13.8)', () => {
  it('names two-phrase forms', () => {
    // Book 13.9.1, Mozart, "Ein Mädchen oder Weibchen": HC, PAC, a b.
    expect(classifyPhrases([p('x', 'hc'), p('y', 'pac')])).toBe('contrastingPeriod');
    // Mozart K. 331: HC then PAC, starting alike.
    expect(classifyPhrases([p('x', 'hc'), p('x', 'pac')])).toBe('parallelPeriod');
    expect(classifyPhrases([p('x', 'iac'), p('x', 'pac')])).toBe('parallelPeriod');
    expect(classifyPhrases([p('x', 'iac'), p('x', 'iac')])).toBe('repeatedPhrase');
    expect(classifyPhrases([p('x', 'iac'), p('x', 'hc')])).toBe('phraseGroup');
    expect(classifyPhrases([p('x', 'pac'), p('y', 'hc')])).toBe('phraseChain');
    // A second cadence no more conclusive than the first isn't a period.
    expect(classifyPhrases([p('x', 'pac'), p('y', 'iac')])).toBeNull();
  });

  it('names three-phrase forms', () => {
    expect(classifyPhrases([p('x', 'hc'), p('x', 'hc'), p('y', 'pac')])).toBe('asymmetricalPeriod');
    expect(classifyPhrases([p('x', 'hc'), p('y', 'iac'), p('y', 'pac')])).toBe(
      'asymmetricalPeriod',
    );
    expect(classifyPhrases([p('x', 'iac'), p('x', 'iac'), p('y', 'hc')])).toBe('phraseGroup');
    expect(classifyPhrases([p('x', 'iac'), p('y', 'iac'), p('z', 'hc')])).toBe('phraseChain');
  });

  it('names four-phrase forms', () => {
    // Book 13.9.2, Mozart K. 333: IAC, HC, IAC, PAC, a b a b′.
    expect(classifyPhrases([p('x', 'iac'), p('y', 'hc'), p('x', 'iac'), p('y', 'pac')])).toBe(
      'doublePeriod',
    );
    // Book 13.9.3, Dédé, Chicago: HC, HC, HC, PAC, a a a a′.
    expect(classifyPhrases([p('x', 'hc'), p('x', 'hc'), p('x', 'hc'), p('x', 'pac')])).toBe(
      'doublePeriod',
    );
    expect(classifyPhrases([p('x', 'iac'), p('x', 'iac'), p('x', 'iac'), p('y', 'pac')])).toBe(
      'doublePeriod',
    );
    // A period twice: the second phrase already ends as conclusively as the fourth (book §13.5.1).
    expect(classifyPhrases([p('x', 'hc'), p('y', 'pac'), p('x', 'hc'), p('y', 'pac')])).toBe(
      'repeatedPeriod',
    );
    expect(classifyPhrases([p('x', 'hc'), p('y', 'pac'), p('x', 'hc'), p('z', 'pac')])).toBe(
      'repeatedPeriod',
    );
  });

  it('explains a form by its cadences and openings', () => {
    const k333 = [p('x', 'iac'), p('y', 'hc'), p('x', 'iac'), p('y', 'pac')];
    const text = explainForm(k333);
    expect(text).toMatch(/IAC, HC, IAC, PAC/);
    expect(text).toMatch(/a b a b′/);
    expect(text).toMatch(/double period/);
    expect(explainForm([p('x', 'hc'), p('x', 'pac')])).toMatch(/begin alike.*parallel period/);
    expect(explainForm([p('x', 'pac'), p('y', 'iac')])).toMatch(/no more conclusive/);
  });
});

describe('cadence names with their article', () => {
  it('says "an" where the word or letter starts with a vowel sound', () => {
    expect(aCadence('iac')).toBe('an imperfect authentic cadence');
    expect(aCadence('pac')).toBe('a perfect authentic cadence');
    expect(aCadence('hc')).toBe('a half cadence');
    expect(aCadence('iac', true)).toBe('an IAC');
    expect(aCadence('hc', true)).toBe('an HC');
    expect(aCadence('pac', true)).toBe('a PAC');
    expect(explainForm([p('x', 'hc'), p('y', 'iac'), p('x', 'hc'), p('y', 'iac')])).not.toMatch(
      /\ba [IAEOU]/,
    );
  });
});

describe('explaining cadences', () => {
  const why = (harmony: string, melody: string) =>
    explainCadence(parseHarmony(harmony, C), parseMelody(melody), C);
  it('says what makes an authentic cadence imperfect', () => {
    expect(why('ii6/h V/h I/w', 'F5/h D5/h C5/w')).toMatch(/V–I.*tonic \(C\).*perfect authentic/);
    expect(why('IV/h V/h I/w', 'C5/h D5/h E5/w')).toMatch(/ends on E, not the tonic/);
    expect(why('IV/h V6/h I/w', 'A4/h G4/h C5/w')).toMatch(/V⁶ is inverted/);
    expect(why('IV/h vii°6/h I/w', 'A4/h B4/h C5/w')).toMatch(/stands in for V/);
    expect(why('I/h IV/h V/w', 'E5/h C5/h B4/w')).toMatch(/stops on V.*half cadence/);
  });
});
