import { parsePitch } from '../../../engine/pitch';
import { parseRhythm } from '../../../engine/rhythm';
import type { StaffRhythm } from './types';
import { renderStaff } from './renderStaff';

const colours = {
  ink: '#123456',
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

  it('cancels an earlier accidental on a staff without bar lines, however far back', () => {
    const container = document.createElement('div');
    const columns = 'E4 F#4 G#4 A4 G4 F4 E4 F4'
      .split(' ')
      .map((n) => ({ notes: [{ pitch: parsePitch(n) }] }));
    renderStaff(container, { clef: 'treble', width: 500, columns }, colours);
    // One ♮ each for G and F; the second F needs none.
    expect(container.textContent.match(/\uE261/g)).toHaveLength(2);
    expect(container.textContent.match(/\uE262/g)).toHaveLength(2);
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

  /** Every number in a path's `d`, as points. */
  const points = (path: Element) => {
    const n = (path.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
    return n.flatMap((x, i) => (i % 2 === 0 ? [{ x, y: n[i + 1] ?? NaN }] : []));
  };
  /** The slur's edge nearest the notes: the only path here made of two cubic curves. */
  const slurOf = (container: Element) => {
    const path = [...container.querySelectorAll('path')].find(
      (el) => el.getAttribute('d')?.match(/C/g)?.length === 2,
    );
    if (!path) throw new Error('no slur');
    const [a, b, c, d] = points(path);
    if (!a || !b || !c || !d) throw new Error('not a curve');
    return Array.from({ length: 101 }, (_, k) => {
      const t = k / 100;
      const at = (axis: 'x' | 'y') =>
        (1 - t) ** 3 * a[axis] +
        3 * t * (1 - t) ** 2 * b[axis] +
        3 * t ** 2 * (1 - t) * c[axis] +
        t ** 3 * d[axis];
      return { x: at('x'), y: at('y') };
    });
  };
  const stemsOf = (container: Element) =>
    [...container.querySelectorAll('.vf-stem path')].map((path) => {
      const [from, to] = points(path);
      if (!from || !to) throw new Error('not a stem');
      return { x: from.x, top: Math.min(from.y, to.y), bottom: Math.max(from.y, to.y) };
    });

  it.each(['A4 C5 B4 A4', 'G4 B4 A4 G4', 'C5 A4 A4 C5', 'C5 F4 C5 C5', 'A4 C5 C5 C5'])(
    'draws a slur above notes whose stems point both ways (%s)',
    (notes) => {
      const container = draw(notes, 'q q q q', { markings: '0-3:slur' });
      const curve = slurOf(container);
      for (const stem of stemsOf(container))
        for (const p of curve.filter((c) => Math.abs(c.x - stem.x) < 8))
          expect(p.y).toBeLessThan(stem.top);
    },
  );

  it.each([
    ['E4 F4 G4 E4', 'below'],
    ['C5 D5 E5 C5', 'above'],
  ])('keeps a slur by the noteheads when the stems agree (%s: %s)', (notes, side) => {
    const container = draw(notes, 'q q q q', { markings: '0-3:slur' });
    const middle = slurOf(container)[50]?.y ?? NaN;
    for (const stem of stemsOf(container))
      if (side === 'below') expect(middle).toBeGreaterThan(stem.bottom);
      else expect(middle).toBeLessThan(stem.top);
  });

  /** Each stem's colour: its own, or its nearest group's. */
  const strokesOf = (container: Element) =>
    [...container.querySelectorAll('.vf-stem path')].map((el) =>
      el.closest('[stroke]')?.getAttribute('stroke'),
    );

  it('draws stems in the ink colour, so they show on the dark theme', () => {
    expect(strokesOf(draw('A4 C5 D5 E5', 'q q 8 8', {}))).toEqual(Array(4).fill(colours.ink));
    expect(strokesOf(draw('B4 B4 B4 B4', 'q q 8 8', { rhythmOnly: true }))).toEqual(
      Array(4).fill(colours.ink),
    );
  });

  it('keeps the mark colour on the stems of marked rhythm notes', () => {
    const container = document.createElement('div');
    renderStaff(
      container,
      {
        clef: 'treble',
        width: 300,
        columns: (['wrong', undefined] as const).map((mark) => ({
          notes: [],
          duration: { value: 'q', dots: 0 },
          ...(mark ? { mark } : {}),
        })),
        rhythm: { timeSignature: { beats: 2, unit: 4 }, rhythmOnly: true },
      },
      colours,
    );
    expect(strokesOf(container)).toEqual([colours.marks.wrong, colours.ink]);
  });
});
