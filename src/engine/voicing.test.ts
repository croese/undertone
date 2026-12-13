import { key } from './key';
import { formatPitch, parsePitchName, pitchToMidi } from './pitch';
import { diatonicChord } from './roman';
import { voiceProgression } from './voicing';

const names = (chords: ReturnType<typeof voiceProgression>) =>
  chords.map((c) => c.map(formatPitch).join(' '));

describe('voiceProgression', () => {
  it('voices I–IV–V–I in C with the tonic on top at the end and smooth upper voices', () => {
    const c = key('C', 'major');
    const chords = [1, 4, 5, 1].map((d) => diatonicChord(c, d));
    const voiced = voiceProgression(chords, parsePitchName('C'));
    expect(names(voiced).at(-1)).toMatch(/^C\d .* C\d$/);
    for (const chord of voiced) {
      const midis = chord.map(pitchToMidi);
      expect(midis).toEqual([...midis].sort((a, b) => a - b));
      expect(midis[0]).toBeGreaterThanOrEqual(40);
      expect(midis[3]).toBeLessThanOrEqual(79);
      // Close position: the upper three within an octave.
      expect((midis[3] as number) - (midis[1] as number)).toBeLessThan(12);
    }
    // Each upper voice moves by at most a 4th between chords.
    const midis = voiced.map((c) => c.map(pitchToMidi));
    for (let i = 1; i < midis.length; i++) {
      for (let v = 1; v < 4; v++) {
        const move = (midis[i]?.[v] ?? 0) - (midis[i - 1]?.[v] ?? 0);
        expect(Math.abs(move)).toBeLessThanOrEqual(5);
      }
    }
  });

  it("puts the chord's bass note in the bass, and leaves it out of the upper voices for sevenths", () => {
    const g = key('G', 'major');
    const [v65] = voiceProgression([diatonicChord(g, 5, true, 1)]);
    expect(v65?.[0]?.letter).toBe('F');
    expect(v65?.[0]?.accidental).toBe(1);
    expect(
      v65
        ?.slice(1)
        .map((p) => p.letter)
        .sort(),
    ).toEqual(['A', 'C', 'D']);
    expect(voiceProgression([])).toEqual([]);
  });

  it('ignores a requested top note that is not in the chord', () => {
    const [chord] = voiceProgression([diatonicChord(key('C', 'major'), 1)], parsePitchName('D'));
    expect(chord).toHaveLength(4);
  });
});
