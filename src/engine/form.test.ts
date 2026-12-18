import { describe, expect, it } from 'vitest';
import {
  classifyLargeForm,
  classifySmallForm,
  continuity,
  explainBinaryPrinciple,
  explainContinuity,
  explainLargeForm,
  explainSmallForm,
  followsBinaryPrinciple,
  type FormPhraseInfo,
  type FormSectionInfo,
  isTwoReprise,
  type KeyDegree,
  type LargeSectionInfo,
  smallFormName,
} from './form';
import type { Cadence } from './phrase';

/** "a/pac-turn:pac@V" → a phrase: opening, ending, cadence, key. */
const ph = (text: string): FormPhraseInfo => {
  const m = /^(\w+)\/([\w-]+):(\w+)(?:@(\w+))?$/.exec(text);
  if (!m) throw new Error(text);
  const [, opening = '', ending = '', cadence = '', key = 'I'] = m;
  return { opening, ending, cadence: cadence as Cadence, key: key as KeyDegree };
};
const sec = (text: string, repeated = true): FormSectionInfo => ({
  phrases: text.split(' ').map(ph),
  repeated,
});

describe('small forms (book ch. 24)', () => {
  it('rounded binary: a contrasting start, then the opening back (§24.4)', () => {
    const piece = [sec('a/hc:hc a/pac:pac@V'), sec('b/hc:hc a/pac:pac')];
    expect(classifySmallForm(piece)).toBe('roundedBinary');
    expect(continuity(piece)).toBe('continuous');
    expect(smallFormName(piece)).toBe('two-reprise continuous rounded binary');
    expect(explainSmallForm(piece)).toMatch(/brings back the piece's opening/);
  });

  it('balanced binary: the first half’s cadence in a new key comes back in the tonic (§24.3)', () => {
    const piece = [sec('a/hc:hc b/turn:pac@V'), sec('c/hc:hc d/turn:pac')];
    expect(classifySmallForm(piece)).toBe('balancedBinary');
    expect(followsBinaryPrinciple(piece)).toBe(true);
    expect(explainBinaryPrinciple(piece)).toMatch(/modulates/);
  });

  it('simple binary: neither (§24.5); sectional when the first half closes in the tonic (§24.2)', () => {
    const piece = [sec('a/hc:hc a/pac:pac'), sec('b/hc:hc c/six:pac')];
    expect(classifySmallForm(piece)).toBe('simpleBinary');
    expect(continuity(piece)).toBe('sectional');
    expect(explainContinuity(piece)).toMatch(/could end the piece/);
    expect(followsBinaryPrinciple(piece)).toBe(false);
    expect(explainBinaryPrinciple(piece)).toMatch(/doesn't modulate/);
  });

  it('a half cadence ending the first section makes it continuous', () => {
    expect(continuity([sec('a/hc:hc'), sec('b/pac:pac')])).toBe('continuous');
  });

  it('ternary: the whole first section back after a middle that stands alone (§24.7–24.8)', () => {
    const a = 'a/hc:hc a/pac:pac';
    const piece = [sec(a, false), sec('b/hc:hc@IV b/pac:pac@IV', false), sec(a, false)];
    expect(classifySmallForm(piece)).toBe('ternary');
    expect(smallFormName(piece)).toBe('sectional ternary');
    expect(isTwoReprise(piece)).toBe(false);
    // A middle of one phrase is too short to stand alone: rounded binary (proportion).
    const short = [sec(a, false), sec('b/hc:hc', false), sec(a, false)];
    expect(classifySmallForm(short)).toBe('roundedBinary');
    // The first section shortened on its return: not a ternary restatement.
    expect(classifySmallForm([sec(a), sec('b/hc:hc b/pac:pac@IV'), sec('a/pac:pac')])).toBe(
      'roundedBinary',
    );
  });
});

describe('large forms (book ch. 25)', () => {
  const s = (scheme: string, keys: string): LargeSectionInfo[] => {
    const ks = keys.split(' ');
    return scheme.split(' ').map((theme, i) => ({ theme, key: (ks[i] ?? 'I') as KeyDegree }));
  };

  it('names rondos by their letters, the refrain always in the tonic (§25.3)', () => {
    expect(classifyLargeForm(s('A B A C A', 'I V I vi I'))).toBe('fivePartRondo');
    expect(classifyLargeForm(s('A B A B A', 'I V I IV I'))).toBe('fivePartRondo');
    expect(classifyLargeForm(s('A B A C A B A', 'I V I IV I I I'))).toBe('sevenPartRondo');
    expect(classifyLargeForm(s('A B A Dev A B A', 'I V I vi I I I'))).toBe('sonataRondo');
    expect(classifyLargeForm(s('A B A C A', 'I V V vi I'))).toBeNull();
    expect(explainLargeForm(s('A B A Dev A B A', 'I V I vi I I I'))).toMatch(/development/);
  });

  it('sonata and sonatina: B away from the tonic, then in it (§25.1)', () => {
    expect(classifyLargeForm(s('A B Dev A B', 'I V vi I I'))).toBe('sonata');
    expect(classifyLargeForm(s('A B A B', 'I V I I'))).toBe('sonatina');
    expect(classifyLargeForm(s('A B Dev A B', 'I V vi I V'))).toBeNull();
    expect(explainLargeForm(s('A B A B', 'I V I I'))).toMatch(/no development/);
  });
});
