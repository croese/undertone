import { describe, expect, it } from 'vitest';
import {
  ACCOMPANIMENT_IDS,
  ACCOMPANIMENTS,
  groupOnsets,
  partLengths,
  stepText,
  stepValues,
} from './texture';

const part = (id: (typeof ACCOMPANIMENT_IDS)[number], role: string) => {
  const p = ACCOMPANIMENTS[id].parts.find((x) => x.role === role);
  if (!p) throw new Error(`no ${role} in ${id}`);
  return p;
};

describe('accompaniment patterns (book ch. 14)', () => {
  it('lays groups of steps end to end', () => {
    expect(groupOnsets([3, 3, 2])).toEqual([0, 3, 6]);
    expect(groupOnsets([3, 3, 2], 8)).toEqual([8, 11, 14]);
  });

  it('writes each pattern as the book counts it', () => {
    // "1 (2) &": beat 1 and the "and" of 2 (§14.4.1).
    expect(stepText(part('oneTwoAnd', 'chord'), 16)).toBe('x.....x.........');
    // "1 2 3 (4) & (1) & (2) & 3" over two bars (§14.4.2).
    expect(stepText(part('barbaraAnn', 'chord'), 32)).toBe('x...x...x.....x...x...x.x.......');
    // 3+3+2 in sixteenths, twice a bar (§14.6.1).
    expect(stepText(part('threeThreeTwo', 'bass'), 16)).toBe('x..x..x.x..x..x.');
    // The 3–2 son clave: 3+3+2 in eighths, then beats 2 and 3 (§14.6).
    expect(stepText(part('sonClave', 'clave'), 32)).toBe('x.....x.....x.......x...x.......');
    // The reggaeton beat: kick on every beat, snare 3+3+2 (§14.6.1.1).
    expect(stepText(part('reggaeton', 'kick'), 16)).toBe('x...x...x...x...');
    expect(stepText(part('reggaeton', 'snare'), 16)).toBe('...x..x....x..x.');
    // 3+3+3+3+2+2 (§14.6.2), 8 threes and 4 twos (§14.6.3), 3+3+4+3+3.
    expect(stepText(part('threes4Twos2', 'chord'), 16)).toBe('x..x..x..x..x.x.');
    expect(stepText(part('threes8Twos4', 'chord'), 32)).toBe('x..x..x..x..x..x..x..x..x.x.x.x.');
    expect(stepText(part('threeThreeFour', 'chord'), 16)).toBe('x..x..x...x..x..');
    // Offbeats: reggae chords never on the beat.
    expect(part('reggae', 'chord').onsets.every((s) => s % 4 === 2)).toBe(true);
    // Alberti: low, high, middle, high.
    expect(part('alberti', 'broken').order).toEqual([0, 2, 1, 2]);
  });

  it('keeps every pattern inside its cycle, in order, with a name of its own', () => {
    const names = new Set<string>();
    for (const id of ACCOMPANIMENT_IDS) {
      const a = ACCOMPANIMENTS[id];
      expect(a.id).toBe(id);
      names.add(a.name);
      for (const p of a.parts) {
        expect([...p.onsets].sort((x, y) => x - y)).toEqual(p.onsets);
        expect(new Set(p.onsets).size).toBe(p.onsets.length);
        for (const s of p.onsets) expect(s >= 0 && s < a.steps).toBe(true);
      }
    }
    expect(names.size).toBe(ACCOMPANIMENT_IDS.length);
  });

  it('holds a note to the next onset unless the part gives a length', () => {
    expect(partLengths(part('oneTwoAnd', 'chord'), 16)).toEqual([6, 10]);
    expect(partLengths(part('reggae', 'chord'), 16)).toEqual([2, 2, 2, 2]);
    // Written as quarters and eighths, sounded shorter.
    expect(partLengths(part('quarters', 'chord'), 16)).toEqual([4, 4, 4, 4]);
    expect(part('quarters', 'chord').play).toBe(3);
  });

  it('writes lengths as notes that start where the usual notation allows, tied', () => {
    expect(stepValues(0, 16)).toEqual([16]);
    expect(stepValues(0, 6)).toEqual([6]);
    // The "and" of 2 held to the bar line: an eighth tied to a half.
    expect(stepValues(6, 10)).toEqual([2, 8]);
    // Across a bar line.
    expect(stepValues(14, 3)).toEqual([2, 1]);
    expect(stepValues(3, 3)).toEqual([1, 2]);
    expect(stepValues(4, 8)).toEqual([4, 4]);
  });
});
