import { fugueAnswer, inventionExposition } from '../engine/fugue';
import { melodyTicks } from '../engine/melody';
import { intervalBetween } from '../engine/interval';
import { degreeNote, degreeOfLetter } from '../engine/key';
import { formatPitch, type Pitch, samePitchName } from '../engine/pitch';
import { WHOLE } from '../engine/rhythm';
import { FUGUE_SUBJECTS, INVENTION_THEMES } from './fugueThemes';

const sounding = (notes: readonly { pitch: Pitch | null }[]) =>
  notes.flatMap((n) => (n.pitch ? [n.pitch] : []));
const text = (notes: readonly { pitch: Pitch | null }[]) =>
  sounding(notes).map(formatPitch).join(' ');
/** No augmented or diminished melodic intervals, and no leap past an octave. */
const singable = (ps: readonly Pitch[]) =>
  ps.slice(1).every((p, i) => {
    const iv = intervalBetween(ps[i] as Pitch, p);
    return iv.quality !== 'A' && iv.quality !== 'd' && iv.number <= 8;
  });

// Every answer, worked out by the rule (5̂ in the head answered by 1̂) and checked by hand.
const ANSWERS: Record<string, [string, string]> = {
  'c-major': ['real', 'G4 A4 B4 C5 D5 B4 G4 C5 B4 A4 G4 A4 G4'],
  'g-major': ['tonal', 'D5 G5 F♯5 G5 A5 F♯5 E5 F♯5 G5 E5 C♯5 D5'],
  'f-major': ['real', 'E5 F5 G5 C5 D5 E5 F5 E5 D5 C5'],
  'd-major': ['tonal', 'D5 A5 G♯5 F♯5 E5 F♯5 D5 E5 F♯5 D5 B4 A4'],
  'b-flat-major': ['tonal', 'F5 B♭4 D5 E5 F5 G5 A5 G5 F5 E5 F5'],
  'a-minor': ['tonal', 'E5 A5 G5 A5 B5 G5 F♯5 E5 D♯5 F♯5 E5'],
  'd-minor': ['real', 'A4 B4 C5 D5 E5 F5 E5 D5 C5 B4 A4'],
  'e-minor': ['tonal', 'E4 B4 A♯4 B4 D5 C♯5 B4 A♯4 C♯5 B4'],
  'g-minor': ['tonal', 'D5 G4 D5 E5 F5 E5 D5 C♯5 D5 E5 C♯5 D5'],
  'c-minor': ['real', 'B♭4 A4 G4 A4 B♭4 C5 D5 E♭5 D5 C5 B♭4 A4 F♯4 G4'],
};

describe('fugue subjects', () => {
  it.each(FUGUE_SUBJECTS.map((s) => [s.id, s] as const))('%s', (id, s) => {
    expect(melodyTicks(s.notes) % WHOLE).toBe(0);
    const notes = sounding(s.notes);
    expect(degreeOfLetter(s.key, (notes.at(-1) as Pitch).letter)).toBe(1);
    expect(singable(notes)).toBe(true);
    const a = fugueAnswer(s.notes, s.key);
    expect([a.tonal ? 'tonal' : 'real', text(a.notes)]).toEqual(ANSWERS[id]);
    expect(singable(sounding(a.notes))).toBe(true);
  });

  it('has real and tonal answers in both modes', () => {
    for (const mode of ['major', 'minor'] as const) {
      const kinds = FUGUE_SUBJECTS.filter((s) => s.key.mode === mode).map(
        (s) => fugueAnswer(s.notes, s.key).tonal,
      );
      expect(kinds).toContain(true);
      expect(kinds).toContain(false);
    }
  });
});

describe('invention themes', () => {
  it.each(INVENTION_THEMES.map((t) => [t.id, t] as const))('%s', (_id, t) => {
    expect(melodyTicks(t.notes)).toBe(WHOLE);
    // The key's own notes only, so moving the theme by scale steps keeps it in the key.
    for (const p of [...sounding(t.notes), t.landing])
      expect(samePitchName(degreeNote(t.key, degreeOfLetter(t.key, p.letter)), p)).toBe(true);
    expect([1, 3, 5]).toContain(degreeOfLetter(t.key, t.landing.letter));
    const x = inventionExposition(t, t.key, { landing: true, raised: true });
    expect(melodyTicks(x.upper)).toBe(5 * WHOLE);
    expect(melodyTicks(x.lower)).toBe(5 * WHOLE);
    // Bar 3's bass is 5̂, bar 5's is 1̂ with 3̂ a 10th above.
    const bass5 = x.lower.at(-1)?.pitch as Pitch;
    expect(degreeOfLetter(t.key, bass5.letter)).toBe(1);
    const top = x.upper.at(-1)?.pitch as Pitch;
    expect(intervalBetween(bass5, top).number).toBe(10);
    expect(singable(sounding(x.upper))).toBe(true);
  });

  it('shows each adjustment somewhere: a 3̂ landing, and raised notes in minor', () => {
    expect(INVENTION_THEMES.some((t) => degreeOfLetter(t.key, t.landing.letter) === 3)).toBe(true);
    for (const t of INVENTION_THEMES.filter((t) => t.key.mode === 'minor')) {
      const x = inventionExposition(t, t.key, { landing: true, raised: true });
      expect(x.adjustments.some((a) => a.reason === 'raised')).toBe(true);
    }
  });
});
