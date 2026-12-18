import { describe, expect, it } from 'vitest';
import { key } from './key';
import {
  barChords,
  chordLetters,
  classifyPopForm,
  explainOpenClosed,
  explainPopForm,
  isClosed,
  isTwelveBarBlues,
  type PopSection,
} from './popForm';

const C = key('C', 'major');
const s = (kind: PopSection['kind'], bars: string): PopSection => ({
  kind,
  name: kind,
  bars: bars.split(' '),
});

const A = 'I vi ii V I vi ii-V I';
const B = 'IV IV I I ii ii V V';
const BLUES = 'I I I I IV IV I I V IV I I';

describe('pop forms', () => {
  it('splits a bar into its chords', () => {
    expect(barChords('ii-V')).toEqual(['ii', 'V']);
    expect(barChords('I')).toEqual(['I']);
  });

  it('knows a 12-bar blues (book §12.4) and its common variants', () => {
    expect(isTwelveBarBlues(BLUES.split(' '))).toBe(true);
    // The quick change (IV in bar 2) and a turnaround (V in bar 12).
    expect(isTwelveBarBlues('I IV I I IV IV I I V IV I V'.split(' '))).toBe(true);
    expect(isTwelveBarBlues('I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 I7'.split(' '))).toBe(true);
    expect(isTwelveBarBlues('I I I I IV IV I I V V I I'.split(' '))).toBe(false);
    expect(isTwelveBarBlues('I I I I IV IV I I V IV I'.split(' '))).toBe(false);
    expect(isTwelveBarBlues('I V vi IV I V vi IV I V vi IV'.split(' '))).toBe(false);
  });

  it('calls a section closed when it ends on I, open otherwise (book §12.5)', () => {
    expect(isClosed(s('a', A), C)).toBe(true);
    expect(isClosed(s('b', B), C)).toBe(false);
    expect(isClosed(s('prechorus', 'ii IV ii IV'), C)).toBe(false);
    expect(explainOpenClosed(s('b', B), C)).toMatch(/ends on V.*open/);
    expect(explainOpenClosed(s('a', A), C)).toMatch(/ends on I.*closed/);
  });

  it('letters sections by their chords', () => {
    expect(chordLetters([s('a', A), s('a', A), s('b', B), s('a', A)])).toEqual([
      'A',
      'A',
      'B',
      'A',
    ]);
  });

  it('names the form', () => {
    expect(classifyPopForm([s('a', A), s('a', A), s('b', B), s('a', A)])).toBe('aaba');
    expect(classifyPopForm([s('a', A), s('b', B), s('a', A), s('c', 'IV IV I vi ii V I I')])).toBe(
      'abac',
    );
    expect(classifyPopForm([s('blues', BLUES), s('blues', BLUES)])).toBe('twelveBarBlues');
    const verse = s('verse', 'vi IV I V vi IV I V');
    const chorus = s('chorus', 'I V vi IV I V IV-V I');
    expect(classifyPopForm([verse, chorus, verse, chorus])).toBe('verseChorusContrasting');
    const same = 'I V vi IV I V vi IV';
    expect(classifyPopForm([s('verse', same), s('chorus', same)])).toBe('verseChorusSimple');
    expect(classifyPopForm([s('a', A), s('b', B)])).toBeNull();
  });

  it('explains the form from the chords', () => {
    expect(explainPopForm([s('a', A), s('a', A), s('b', B), s('a', A)])).toMatch(/A A B A.*AABA/);
    expect(explainPopForm([s('blues', BLUES)])).toMatch(/12 bars/);
    const same = 'I V vi IV I V vi IV';
    expect(explainPopForm([s('verse', same), s('chorus', same)])).toMatch(/same chords.*simple/);
  });
});
