import { parsePitch } from '../../../engine/pitch';
import { parseRhythm } from '../../../engine/rhythm';
import type { StaffRhythm } from './types';
import { renderStaff } from './renderStaff';

const colours = {
  ink: '#000',
  marks: { selected: '#00f', correct: '#0a0', wrong: '#a00', expected: '#888', warning: '#aa0' },
};

function draw(notes: string, rhythm: string, extra: StaffRhythm) {
  const container = document.createElement('div');
  const events = parseRhythm(rhythm);
  renderStaff(
    container,
    {
      clef: 'treble',
      width: 500,
      columns: notes
        .split(' ')
        .map((n, i) => ({ notes: [{ pitch: parsePitch(n) }], duration: events[i]?.duration })),
      rhythm: { timeSignature: { beats: 4, unit: 4 }, ...extra },
    },
    colours,
  );
  return container;
}

describe('renderStaff with performance markings', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('draws words, endings, dynamics and the octave line', () => {
    const text = draw('C5 D5 E5 C5', 'q q q q', {
      markings: 'tempo=Allegro 0:mf 1:rit 2:breath 3:sfz 0-1:ending1 2-3:ending2 0-3:8va',
    }).textContent;
    for (const t of [
      'Allegro',
      '\uE521\uE522',
      'rit.',
      '\uE4CE',
      '\uE524\uE522\uE525',
      '1.',
      '2.',
      '8va',
    ])
      expect(text).toContain(t);
  });

  it('puts articulations on their notes, and draws every bar sign, slur, hairpin and clef', () => {
    const plain = draw('C5 D5 E5 C5 D5', 'q q q q w', {});
    const marked = draw('C5 D5 E5 C5 D5', 'q q q q w', {
      markings:
        'clef8 0:staccato 1:accent 2:marcato 3:fermata 4:tenuto 0:repeat-start 3:repeat-end 4:final 0-1:slur 0-1:cresc 2-3:dim',
    });
    // Bravura's staccato, accent, marcato, fermata and tenuto, above the notes because these stems point down.
    for (const glyph of ['\uE1E7', '\uE4A0', '\uE4AC', '\uE4C0', '\uE4A4']) {
      expect(marked.textContent).toContain(glyph);
      expect(plain.textContent).not.toContain(glyph);
    }
    expect(marked.querySelectorAll('path').length).toBeGreaterThan(
      plain.querySelectorAll('path').length,
    );
  });

  it('prints an accidental once a bar when they carry', () => {
    const sharps = (carryAccidentals: boolean) =>
      (
        draw('F#4 G4 F#4 G4 F#4', 'q q q q w', { carryAccidentals }).textContent.match(/\uE262/g) ??
        []
      ).length;
    expect(sharps(false)).toBe(3);
    expect(sharps(true)).toBe(2);
  });

  it('points stems towards the middle of the staff', () => {
    const [low, high] = [...draw('E4 E5', 'q q', {}).querySelectorAll('.vf-stem path')].map(
      (path) => {
        const [, y1 = 0, , y2 = 0] =
          (path.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
        return y2 > y1 ? 'down' : 'up';
      },
    );
    expect([low, high]).toEqual(['up', 'down']);
  });
});
