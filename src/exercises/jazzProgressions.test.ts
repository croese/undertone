import { describe, expect, it } from 'vitest';
import { guideTones } from '../engine/jazzVoicing';
import { makeJazzChord } from '../engine/jazz';
import { allKeys, key } from '../engine/key';
import { formatPitchName, parsePitchName, pitchClass } from '../engine/pitch';
import {
  type JazzProgression,
  PROGRESSION_IDS,
  progressionChords,
  progressionInfo,
  tritoneSubstitute,
} from './jazzProgressions';

const inC = (id: JazzProgression, rich = false) =>
  progressionChords(id, key('C', progressionInfo(id).mode), rich)
    .map((c) => c.symbol)
    .join(' ');

describe('jazz progressions (§31.8, read from the book)', () => {
  it('are the chords the book gives in C', () => {
    expect(inC('ii-V-I', true)).toBe('Dm9 G9(13) CΔ9');
    expect(inC('ii-V-i', true)).toBe('Dm9(♭5) G7(♯9,♯5) Cm6/9');
    expect(inC('iii-vi-ii-V-I')).toBe('Em7 Am7 Dm7 G7 CΔ7');
    expect(inC('dominants')).toBe('E7 A7 D7 G7');
    expect(inC('dominants-sub')).toBe('E7 E♭7 D7 D♭7');
    expect(inC('ii-subV-I')).toBe('Dm7 D♭7 CΔ7');
    expect(inC('blues', true)).toBe(
      'C6/9 F9(13) C9(13) C7(♯9,♯5) F9(13) F9(13) C9(13) A7(♯9,♯5) Dm9 G7(♯9,♯5) C9(13) E♭9(13) D9(13) D♭9(13)',
    );
  });

  it('has 12 bars of blues, on lines of whole bars', () => {
    const { chords, rows = [] } = progressionInfo('blues');
    expect(chords.reduce((n, c) => n + (c.bars ?? 1), 0)).toBe(12);
    expect(rows.reduce((a, b) => a + b, 0)).toBe(chords.length);
  });

  it('writes roots as a lead sheet does in every key', () => {
    for (const id of PROGRESSION_IDS)
      for (const k of allKeys(progressionInfo(id).mode))
        for (const [i, c] of progressionChords(id, k).entries())
          if (progressionInfo(id).chords[i]?.flat) {
            expect(Math.abs(c.root.accidental)).toBeLessThan(2);
            expect(['C♭', 'F♭', 'E♯', 'B♯']).not.toContain(formatPitchName(c.root));
          }
    expect(progressionChords('ii-subV-I', key('B♭', 'major'))[1]?.symbol).toBe('B7');
  });

  it('marks real substitutes, which share the dominant’s 3rd and 7th', () => {
    const guides = (root: string) => {
      const chord = makeJazzChord(parsePitchName(root), '7');
      const g = guideTones(chord);
      return [g?.third, g?.seventh]
        .map((i) => pitchClass(chord.tones[i ?? 0] ?? chord.root))
        .sort();
    };
    for (const r of ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'D♭', 'E♭', 'F♯', 'A♭', 'B♭']) {
      const sub = tritoneSubstitute(parsePitchName(r));
      expect(guides(formatPitchName(sub))).toEqual(guides(r));
    }
    expect(formatPitchName(tritoneSubstitute(parsePitchName('G')))).toBe('D♭');
    expect(formatPitchName(tritoneSubstitute(parsePitchName('C')))).toBe('G♭');
    const pcs = (id: JazzProgression) =>
      progressionChords(id, key('C', 'major')).map((c) => pitchClass(c.root));
    for (const i of progressionInfo('dominants-sub').substitutes ?? [])
      expect(((pcs('dominants-sub')[i] ?? 0) - (pcs('dominants')[i] ?? 0) + 12) % 12).toBe(6);
  });
});
