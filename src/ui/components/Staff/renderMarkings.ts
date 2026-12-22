/**
 * Draws performance markings (engine/markings.ts) on a staff that renderStaff.ts is drawing: articulations are VexFlow
 * modifiers, added before the notes are spaced; dynamics, hairpins, slurs, octave lines and endings go in afterwards,
 * once each note has its place. For one staff at a time (not a grand staff).
 */
import {
  Articulation,
  BarlineType,
  Curve,
  ModifierPosition,
  type Note,
  type RenderContext,
  type Stave,
  StaveNote,
} from 'vexflow/bravura';
import type { BarSign, Markings, NoteSign } from '../../../engine/markings';
import type { Colours } from './vexCommon';

const ARTICULATIONS: Partial<Record<NoteSign, string>> = {
  staccato: 'a.',
  tenuto: 'a-',
  accent: 'a>',
  marcato: 'a^',
  fermata: 'a@a',
};

/** Bravura's glyphs for the dynamic letters and the pauses (SMuFL code points). */
const GLYPHS: Record<string, string> = {
  p: '\uE520',
  m: '\uE521',
  f: '\uE522',
  s: '\uE524',
  z: '\uE525',
  breath: '\uE4CE',
  caesura: '\uE4D1',
};
const glyphs = (letters: string) => letters.replace(/./g, (c) => GLYPHS[c] ?? '');

export const BARLINES: Record<BarSign, BarlineType> = {
  'repeat-start': BarlineType.REPEAT_BEGIN,
  'repeat-end': BarlineType.REPEAT_END,
  double: BarlineType.DOUBLE,
  final: BarlineType.END,
};

/** The sign on the bar line between column `i - 1` and column `i`, if there is one. */
export function barSignBefore(m: Markings, i: number): BarSign | undefined {
  return m.bars.find((b) => (b.sign === 'repeat-start' ? b.at === i : b.at === i - 1))?.sign;
}

export function addArticulations(notes: readonly Note[], m: Markings, colours: Colours): void {
  for (const { at, sign } of m.signs) {
    const code = ARTICULATIONS[sign];
    const note = notes[at];
    if (!code || !(note instanceof StaveNote)) continue;
    // A fermata and a marcato always sit above; the rest go by the notehead, away from the stem (or from
    // where a whole note's would be).
    const above = sign === 'fermata' || sign === 'marcato' || note.getStemDirection() < 0;
    const mark = new Articulation(code).setPosition(
      above ? ModifierPosition.ABOVE : ModifierPosition.BELOW,
    );
    mark.setStyle({ fillStyle: colours.ink, strokeStyle: colours.ink });
    note.addModifier(mark, 0);
  }
}

/**
 * A slur: by the noteheads, away from the stems. When the stems point both ways it goes above everything instead,
 * arched enough to clear the notes under it.
 */
function slur(notes: readonly Note[], from: number, to: number): Curve {
  const under = notes
    .slice(from, to + 1)
    .filter((n): n is StaveNote => n instanceof StaveNote && !n.isRest());
  const mixed = new Set(under.map((n) => n.getStemDirection())).size > 1;
  const [first, last] = [under[0], under.at(-1)];
  let height = 12;
  if (mixed && first && last) {
    const top = (n: StaveNote) => {
      const { topY, baseY } = n.getStemExtents();
      return Math.min(topY, baseY);
    };
    const [x0, x1] = [first.getTieRightX(), last.getTieLeftX()];
    for (const n of under.slice(1, -1)) {
      const t = (n.getStemX() - x0) / (x1 - x0);
      const level = top(first) + (top(last) - top(first)) * t;
      // A cubic curve rises by 3t(1 - t) of its control points' height.
      height = Math.max(height, (level - top(n)) / (3 * t * (1 - t)));
    }
  }
  return new Curve(notes[from], notes[to], {
    cps: [
      { x: 0, y: height },
      { x: 0, y: height },
    ],
    // `auto`: each end at its stem's tip if the stem is on the slur's side, else at the notehead.
    ...(mixed ? { openingDirection: 'down', position: 'auto', positionEnd: 'auto' } : {}),
  });
}

export function drawMarkings(
  context: RenderContext,
  stave: Stave,
  notes: readonly Note[],
  m: Markings,
): void {
  const x = (i: number) => (notes[i]?.getAbsoluteX() ?? stave.getNoteStartX()) + 6;
  const top = stave.getYForLine(0);
  const bottom = stave.getYForLine(4);
  const under = bottom + 44;
  const line = (...points: [number, number][]) => {
    context.beginPath();
    points.forEach(([px, py], k) => {
      if (k === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.stroke();
  };
  context.save();
  context.setLineWidth(1.3);

  context.setFont('Bravura', 24);
  const dynamics = [
    ...m.dynamics.map((d) => ({ at: d.at, letters: d.sign })),
    ...m.signs.filter((s) => s.sign === 'sfz').map((s) => ({ at: s.at, letters: 'sfz' })),
  ];
  for (const { at, letters } of dynamics)
    context.fillText(glyphs(letters), x(at) - 6 * letters.length, under);
  for (const { at, sign } of m.signs)
    if (sign === 'breath' || sign === 'caesura')
      context.fillText(GLYPHS[sign] ?? '', x(at) + 16, top + 2);

  context.setFont('Academico', 13, 'normal', 'italic');
  for (const { at, sign } of m.signs)
    if (sign === 'rit' || sign === 'accel') context.fillText(`${sign}.`, x(at) - 8, under);

  for (const { from, to, sign } of m.spans) {
    if (sign === 'cresc' || sign === 'dim') {
      // Clear of a dynamic at either end.
      const has = (i: number) => dynamics.some((d) => d.at === i);
      const [a, b] = [x(from) + (has(from) ? 16 : -4), x(to) + (has(to) ? -18 : 6)];
      const mid = under - 6;
      const [narrow, wide] = sign === 'cresc' ? [a, b] : [b, a];
      line([wide, mid - 6], [narrow, mid], [wide, mid + 6]);
    } else if (sign === 'slur') {
      slur(notes, from, to).setContext(context).draw();
    } else if (sign === '8va' || sign === '8vb') {
      const y = sign === '8va' ? top - 26 : bottom + 34;
      context.setFont('Academico', 14, 'normal', 'italic');
      context.fillText(sign, x(from) - 8, y);
      const end = x(to) + 10;
      for (let px = x(from) + 26; px < end - 4; px += 9) line([px, y - 4], [px + 5, y - 4]);
      line([end, y - 4], [end, y + (sign === '8va' ? 6 : -14)]);
    } else {
      const y = top - 34;
      const start = x(from) - 14;
      const end = x(to) + 18;
      line(
        [start, y + 16],
        [start, y],
        [end, y],
        ...(sign === 'ending1' ? [[end, y + 16] as [number, number]] : []),
      );
      context.setFont('Academico', 13);
      context.fillText(sign === 'ending1' ? '1.' : '2.', start + 5, y + 14);
    }
  }
  if (m.tempo) {
    context.setFont('Academico', 15, 'bold');
    context.fillText(m.tempo, stave.getX() + 2, top - 28);
  }
  context.restore();
}
