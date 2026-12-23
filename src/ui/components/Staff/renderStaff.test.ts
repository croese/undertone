/**
 * The real VexFlow renderer, drawn into jsdom. jsdom has no text metrics, so widths and x positions are off,
 * but heights come from the staff lines and are right: enough to check where beams go.
 */
import { key } from '../../../engine/key';
import { parsePitch } from '../../../engine/pitch';
import { parseRhythm, parseTimeSignature, valueTicks } from '../../../engine/rhythm';
import type { VoiceName } from '../../../engine/voiceLeading';
import { describeStaff } from './describeStaff';
import { renderStaff } from './renderStaff';
import type { StaffNote, StaffRhythm } from './types';

const colours = {
  ink: '#000',
  marks: { selected: 'b', correct: 'g', wrong: 'r', expected: 'p', warning: 'o' },
};

/** Each beam: which way its stems point, the y span of the beam, and its noteheads' ys (from the stems' roots). */
function beamsOf(container: HTMLElement) {
  return [...container.querySelectorAll('.vf-beam')].map((g) => {
    const stems = [...g.querySelectorAll('.vf-stem path')].map((p) =>
      (p.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number),
    );
    const bar = [...g.querySelectorAll(':scope > path')].at(-1)?.getAttribute('d') ?? '';
    const ys = (bar.match(/-?[\d.]+/g) ?? []).map(Number).filter((_, i) => i % 2 === 1);
    const heads = stems.map((s) => s?.[1] ?? 0);
    const tips = stems.map((s) => s?.[3] ?? 0);
    return {
      down: (tips[0] ?? 0) > (heads[0] ?? 0),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
      heads,
    };
  });
}

function draw(voices: Partial<Record<VoiceName, [string, string?]>>) {
  const container = document.createElement('div');
  const notes: StaffNote[] = Object.entries(voices).map(([voice, [pitch, nct]]) => ({
    pitch: parsePitch(pitch),
    voice: voice as VoiceName,
    ...(nct ? { nct: { pitch: parsePitch(nct), onBeat: false } } : {}),
  }));
  renderStaff(container, { clef: 'grand', width: 300, columns: [{ notes }] }, colours);
  return beamsOf(container);
}

describe('renderStaff: four parts with non-chord tones', () => {
  beforeEach(() => {
    // No canvas: say so up front (jsdom would print "not implemented" for each text VexFlow measures), and
    // quiet VexFlow's warning that it has no text metrics.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('keeps the alto’s and tenor’s beams apart when both split the beat (review of M7b)', () => {
    // IV in C: the alto C4–D4 and the tenor A3–B3, a 3rd apart across the gap between the staves.
    const beams = draw({
      bass: ['F2'],
      tenor: ['A3', 'B3'],
      alto: ['C4', 'D4'],
      soprano: ['F4'],
    });
    expect(beams).toHaveLength(2);
    const alto = beams.find((b) => b.down);
    const tenor = beams.find((b) => !b.down);
    if (!alto || !tenor) throw new Error('expected a down-stemmed and an up-stemmed beam');
    // Alto stems down and tenor stems up, each beam beyond its own noteheads…
    expect(alto.top).toBeGreaterThan(Math.max(...alto.heads));
    expect(tenor.bottom).toBeLessThan(Math.min(...tenor.heads));
    // …and the alto's above the tenor's, with room between: two groups, not one of four.
    expect(alto.bottom).toBeLessThan(tenor.top);
  });

  it('leaves the stems at full length when only one inner voice has eighths', () => {
    const [alto] = draw({ bass: ['F2'], tenor: ['A3'], alto: ['C4', 'D4'], soprano: ['F4'] });
    if (!alto) throw new Error('no beam');
    expect(alto.down).toBe(true);
    // A usual stem is 3½ spaces (35px); a shortened one stops near the notehead.
    expect(alto.bottom - Math.max(...alto.heads)).toBeGreaterThan(25);
  });
});

describe('renderStaff: accidentals in four parts', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  const NAMES: Record<string, string> = { '\uE260': '♭', '\uE261': '♮', '\uE262': '♯' };

  /**
   * The sign on every note, chord by chord, bass to soprano, a dot for none; a split beat's two signs together. A note is
   * written as in lessons: `G4>F#4` is a chord tone, then its non-chord tone, and `F#4<F4` one on the beat.
   */
  function signs(chords: string, tonic?: string): string[] {
    const container = document.createElement('div');
    const voices: VoiceName[] = ['bass', 'tenor', 'alto', 'soprano'];
    const columns = chords.split(' | ').map((chord) => ({
      notes: chord.split(' ').map((text, v): StaffNote => {
        const voice = voices[v] as VoiceName;
        const [a = '', b] = text.split(/[<>]/);
        if (!b) return { pitch: parsePitch(a), voice };
        const onBeat = text.includes('<');
        const [nct, chordTone] = onBeat ? [a, b] : [b, a];
        return { pitch: parsePitch(chordTone), voice, nct: { pitch: parsePitch(nct), onBeat } };
      }),
    }));
    const keySignature = tonic ? key(tonic, 'major') : undefined;
    renderStaff(container, { clef: 'grand', width: 600, columns, keySignature }, colours);
    const drawn = [...container.querySelectorAll('.vf-stavenote')].map((n) => {
      const sign = Object.keys(NAMES).find((glyph) => n.textContent.includes(glyph));
      return sign ? (NAMES[sign] as string) : '.';
    });
    // Drawn voice by voice: soprano, alto, tenor, bass.
    const byVoice = new Map<number, string[]>(
      ([3, 2, 1, 0] as const).map((v) => [
        v,
        columns.map((c) => drawn.splice(0, c.notes[v]?.nct ? 2 : 1).join('')),
      ]),
    );
    return columns.map((_, i) => [0, 1, 2, 3].map((v) => byVoice.get(v)?.[i]).join(' '));
  }

  it('cancels an accidental from any earlier chord (PR 40 review)', () => {
    expect(signs('Eb3 G3 Eb4 Bb4 | A2 Gb3 Eb4 C5 | Bb2 F3 D4 Bb4 | Eb3 G3 Eb4 Bb4', 'E♭')).toEqual([
      '. . . .',
      '♮ ♭ . .',
      '. . . .',
      '. ♮ . .',
    ]);
  });

  it('cancels one from an earlier non-chord tone, and on a second eighth', () => {
    expect(signs('C3 E3 C4 G4>F#4 | C3 E3 C4 G4 | C3 E3 C4 G4>F4 | C3 E3 C4 F4')).toEqual([
      '. . . .♯',
      '. . . .',
      '. . . .♮',
      '. . . .',
    ]);
  });

  it('takes a split beat in the order it sounds', () => {
    // On the beat, F♯ comes first and F cancels it at once: the later F needs nothing.
    expect(signs('F3 A3 C4 F#4<F4 | C3 G3 C4 E4 | F3 A3 C4 F4')).toEqual([
      '. . . ♯♮',
      '. . . .',
      '. . . .',
    ]);
    // Off the beat, F♯ comes last, so the later F does.
    expect(signs('F3 A3 C4 F4>F#4 | C3 G3 C4 E4 | F3 A3 C4 F4')).toEqual([
      '. . . .♯',
      '. . . .',
      '. . . ♮',
    ]);
  });
});

describe('renderStaff: parts on their own staves (M7c)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('draws a staff per part, with bar lines, ties and a rest, and reports where each slot is', () => {
    const container = document.createElement('div');
    const p = parsePitch;
    const layout = renderStaff(
      container,
      {
        clef: 'treble',
        columns: [],
        width: 600,
        lines: [
          {
            clef: 'treble',
            name: 'Counterpoint',
            notes: [
              { pitch: null, duration: 'h', rest: true },
              { pitch: p('A4'), duration: 'h', tie: true, slot: 0 },
              { pitch: p('A4'), duration: 'h' },
              { pitch: p('G4'), duration: 'h', slot: 1 },
              { pitch: p('F♯4'), duration: 'w', slot: 2 },
            ],
          },
          {
            clef: 'bass',
            name: 'Cantus firmus',
            notes: ['D3', 'E3', 'D3'].map((n) => ({ pitch: p(n), duration: 'w' as const })),
          },
        ],
      },
      colours,
    );
    expect(layout.staves.map((s) => s.clef)).toEqual(['treble', 'bass']);
    expect(layout.staves[1]?.middleY).toBeGreaterThan(layout.staves[0]?.middleY ?? 0);
    expect(layout.columnX).toHaveLength(3);
    expect(layout.columnX[1]).toBeGreaterThan(layout.columnX[0] ?? 0);
    expect(container.querySelectorAll('.vf-stavetie')).toHaveLength(1);
    // Two bar lines in each part, between its three bars.
    expect(container.querySelectorAll('.vf-barnote, .vf-stavebarline').length).toBeGreaterThan(0);
    expect(container.textContent).toContain('Cantus firmus');
  });

  it('draws a part that stops part-way through a beat (BWV 847’s opening, 2½ beats)', () => {
    const container = document.createElement('div');
    const p = parsePitch;
    expect(() =>
      renderStaff(
        container,
        {
          clef: 'treble',
          columns: [],
          width: 600,
          lines: [
            {
              clef: 'treble',
              name: 'Subject',
              notes: [
                { pitch: null, duration: '8', rest: true },
                { pitch: p('C5'), duration: '16' },
                { pitch: p('B4'), duration: '16' },
                { pitch: p('C5'), duration: '8' },
                { pitch: p('G4'), duration: '8' },
                { pitch: p('A♭4'), duration: '8' },
              ],
            },
          ],
        },
        colours,
      ),
    ).not.toThrow();
    // C–B in the first beat's second half, C–G in the second beat; A♭ alone.
    expect(container.querySelectorAll('.vf-beam')).toHaveLength(2);
  });

  it('draws parts that last different times in a bar (a motive over its augmentation)', () => {
    const container = document.createElement('div');
    const part = (name: string, duration: '16' | '8') => ({
      clef: 'treble' as const,
      name,
      notes: ['C4', 'D4', 'E4', 'F4', 'G4'].map((n) => ({ pitch: parsePitch(n), duration })),
    });
    const draw = () =>
      renderStaff(
        container,
        {
          clef: 'treble',
          columns: [],
          width: 400,
          lines: [part('Motive', '16'), part('Augmentation', '8')],
        },
        colours,
      );
    expect(draw).not.toThrow();
    expect(container.querySelectorAll('.vf-stavenote')).toHaveLength(10);
  });
});

describe('renderStaff: stems on a part staff go by where the notes sit (M8c)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  let lastContainer = document.createElement('div');
  const down = (path: Element) => {
    const [, y1 = 0, , y2 = 0] =
      (path.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
    return y2 > y1;
  };
  /** Each beam's stems, by direction (true: down). */
  const beams = () =>
    [...lastContainer.querySelectorAll('.vf-beam')].map((g) =>
      [...g.querySelectorAll('.vf-stem path')].map(down),
    );

  /** Each stem's direction, in drawing order: true when it points down. */
  function stemsDown(
    notes: { pitch: string | string[]; duration: 'q' | '8' | '16' | 'h' }[],
    clef: 'treble' | 'bass' = 'treble',
  ) {
    const container = document.createElement('div');
    renderStaff(
      container,
      {
        clef,
        columns: [],
        width: 600,
        lines: [
          {
            clef,
            name: 'Part',
            notes: notes.map(({ pitch, duration }) => {
              const [first, ...rest] = (Array.isArray(pitch) ? pitch : [pitch]).map(parsePitch);
              return { pitch: first ?? null, duration, ...(rest.length ? { also: rest } : {}) };
            }),
          },
        ],
      },
      colours,
    );
    lastContainer = container;
    return [...container.querySelectorAll('.vf-stem path')].map((path) => {
      const [, y1 = 0, , y2 = 0] =
        (path.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
      return y2 > y1;
    });
  }

  it('turns a note on or above the middle line down, and one below it up', () => {
    expect(
      stemsDown([
        { pitch: 'C5', duration: 'q' },
        { pitch: 'B4', duration: 'q' },
        { pitch: 'A4', duration: 'q' },
        { pitch: 'E4', duration: 'q' },
      ]),
    ).toEqual([true, true, false, false]);
    expect(
      stemsDown(
        [
          { pitch: 'E3', duration: 'h' },
          { pitch: 'G2', duration: 'h' },
        ],
        'bass',
      ),
    ).toEqual([true, false]);
  });

  it('gives a beamed group one direction, from the note farthest from the middle line', () => {
    // Beamed by the beat. A4 G5 A4 A4: G5 is farthest (above), so all four down; E4 C5 E4 C5: E4 is farthest
    // (below), all up.
    stemsDown(
      ['A4', 'G5', 'A4', 'A4', 'E4', 'C5', 'E4', 'C5'].map((pitch) => ({
        pitch,
        duration: '16' as const,
      })),
    );
    expect(beams()).toEqual([
      [true, true, true, true],
      [false, false, false, false],
    ]);
  });

  it('draws a chord on one stem, its direction from the outer notes', () => {
    // C4 E4 G4: all below the middle line, up. G4 C5 E5: E5 is 3 above, G4 2 below, down.
    expect(
      stemsDown([
        { pitch: ['C4', 'E4', 'G4'], duration: 'h' },
        { pitch: ['G4', 'C5', 'E5'], duration: 'h' },
      ]),
    ).toEqual([false, true]);
  });
});

describe('renderStaff: signs, pickups and long rests', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  function rhythm(text: string, model: StaffRhythm) {
    const container = document.createElement('div');
    const columns = parseRhythm(text).map(({ duration, rest }) => ({ notes: [], duration, rest }));
    renderStaff(container, { clef: 'treble', width: 500, columns, rhythm: model }, colours);
    return container;
  }

  it('draws the common-time and cut-time signs', () => {
    const sign = (time: string) =>
      rhythm('w', { timeSignature: parseTimeSignature(time), rhythmOnly: true }).textContent;
    expect(sign('C')).toContain('\uE08A');
    expect(sign('C|')).toContain('\uE08B');
    expect(sign('4/4')).not.toContain('\uE08A');
  });

  it('puts a bar line after a pickup', () => {
    const timeSignature = parseTimeSignature('3/4');
    // The notes drawn before the bar line inside the staff.
    const before = (pickup?: number) => {
      const drawn = rhythm('q q q q', {
        timeSignature,
        rhythmOnly: true,
        ...(pickup ? { pickup } : {}),
      });
      const order = [...drawn.querySelectorAll('.vf-stavenote, .vf-stavebarline')].map((g) =>
        g.classList.contains('vf-stavenote'),
      );
      // The staff's own outer lines come first.
      const notes = order.slice(order.indexOf(true));
      return notes.indexOf(false);
    };
    expect(before()).toBe(3);
    expect(before(valueTicks('q'))).toBe(1);
  });

  it('draws several silent bars as one rest with their number', () => {
    // This sign is as long as its glyphs are wide, so give them a width.
    const box = { width: 10, fontBoundingBoxAscent: 5, fontBoundingBoxDescent: 5 };
    const measured = { ...box, actualBoundingBoxAscent: 5, actualBoundingBoxDescent: 5 };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      measureText: () => ({ ...measured, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 10 }),
    } as unknown as RenderingContext);
    const container = document.createElement('div');
    const model = { clef: 'treble' as const, width: 300, columns: [], rhythm: { restBars: 8 } };
    renderStaff(container, model, colours);
    expect(container.textContent).toContain('\uE088');
    expect(describeStaff(model)).toBe('Treble staff: a rest of 8 bars');
  });
});
