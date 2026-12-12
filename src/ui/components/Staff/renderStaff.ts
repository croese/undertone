/**
 * Draws a StaffModel with VexFlow (SVG). The only module that imports VexFlow, loaded on demand by
 * Staff.tsx so the ~1 MB library and its music font aren't in the first download.
 *
 * Notation decisions (which accidentals to print, which staff a note goes on) come from the engine
 * (`engine/notation.ts`); this file only translates them into VexFlow objects.
 */
import {
  Accidental,
  Formatter,
  GhostNote,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  Voice,
  type Note,
} from 'vexflow/bravura';
import { signatureCount } from '../../../engine/key';
import {
  type Clef,
  displayedAccidentals,
  splitGrandStaff,
  sortForStaff,
} from '../../../engine/notation';
import type { Pitch } from '../../../engine/pitch';
import type {
  NoteMark,
  StaffColumn,
  StaffLayout,
  StaffModel,
  StaveLayout,
  StaffNote,
} from './types';

const ACCIDENTAL_CODES: Record<string, string> = {
  '♯': '#',
  '♭': 'b',
  '♮': 'n',
  '𝄪': '##',
  '𝄫': 'bb',
};
const STAVE_GAP = 90;
const TOP = 30;
const LEFT = 10;

export interface Colours {
  ink: string;
  marks: Record<NoteMark, string>;
}

function keySpec(model: StaffModel): string | null {
  if (!model.keySignature) return null;
  const count = signatureCount(model.keySignature);
  if (count === 0) return null;
  return count > 0 ? `sharps_${String(count)}` : `flats_${String(-count)}`;
}

function vexKey(p: Pitch): string {
  return `${p.letter.toLowerCase()}/${String(p.octave)}`;
}

function makeNote(
  notes: readonly StaffNote[],
  clef: Clef,
  model: StaffModel,
  colours: Colours,
): Note {
  if (notes.length === 0) return new GhostNote({ duration: 'w' });
  const sorted = sortForStaff(notes.map((n) => n.pitch));
  const ordered = sorted.map((p) => notes.find((n) => n.pitch === p) as StaffNote);
  const note = new StaveNote({ keys: sorted.map(vexKey), duration: 'w', clef });
  // VexFlow draws ledger lines grey by default, which disappears on the dark theme.
  note.setLedgerLineStyle({ strokeStyle: colours.ink, fillStyle: colours.ink });
  displayedAccidentals(sorted, model.keySignature).forEach((symbol, index) => {
    if (symbol) note.addModifier(new Accidental(ACCIDENTAL_CODES[symbol] ?? 'n'), index);
  });
  ordered.forEach((n, index) => {
    const colour = n.mark ? colours.marks[n.mark] : colours.ink;
    note.setKeyStyle(index, { fillStyle: colour, strokeStyle: colour });
  });
  return note;
}

/** Notes of one column that belong on a given staff. */
function partFor(column: StaffColumn, clef: Clef, grand: boolean): StaffNote[] {
  if (!grand) return column.notes;
  const { treble, bass } = splitGrandStaff(column.notes.map((n) => n.pitch));
  const keep = new Set(clef === 'treble' ? treble : bass);
  return column.notes.filter((n) => keep.has(n.pitch));
}

/** Render into `container` (cleared first) and return the layout for hit-testing. */
export function renderStaff(
  container: HTMLElement,
  model: StaffModel,
  colours: Colours,
): StaffLayout {
  container.replaceChildren();
  const grand = model.clef === 'grand';
  const clefs: Clef[] = grand ? ['treble', 'bass'] : [model.clef as Clef];
  const height = TOP + clefs.length * STAVE_GAP + 60;
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(model.width, height);
  const context = renderer.getContext();
  context.setFillStyle(colours.ink);
  context.setStrokeStyle(colours.ink);

  const spec = keySpec(model);
  const staveWidth = model.width - LEFT * 2;
  const staves = clefs.map((clef, index) => {
    const stave = new Stave(
      LEFT + (grand ? 20 : 0),
      TOP + index * STAVE_GAP,
      staveWidth - (grand ? 20 : 0),
    );
    stave.addClef(clef);
    if (spec) stave.addKeySignature(spec);
    stave.setContext(context).draw();
    return stave;
  });
  const [first, last] = [staves[0] as Stave, staves[staves.length - 1] as Stave];
  if (grand) {
    for (const type of ['brace', 'singleLeft'] as const) {
      new StaveConnector(first, last).setType(type).setContext(context).draw();
    }
  }

  const columns = model.columns.length > 0 ? model.columns : [{ notes: [] }];
  const voices = clefs.map((clef) => {
    const voice = new Voice({ numBeats: 4 * columns.length, beatValue: 4 });
    voice.addTickables(
      columns.map((column) => makeNote(partFor(column, clef, grand), clef, model, colours)),
    );
    return voice;
  });
  const startX = Math.max(...staves.map((s) => s.getNoteStartX()));
  for (const s of staves) s.setNoteStartX(startX);
  const formatter = new Formatter();
  for (const v of voices) formatter.joinVoices([v]);
  formatter.format(voices, Math.max(40, first.getNoteEndX() - startX - 20));
  voices.forEach((v, index) => {
    v.draw(context, staves[index]);
  });

  const columnX = (voices[0] as Voice).getTickables().map((t) => t.getAbsoluteX() + 8);
  const staveLayouts: StaveLayout[] = staves.map((stave, index) => ({
    clef: clefs[index] as Clef,
    middleY: stave.getYForLine(2),
    lineSpacing: stave.getSpacingBetweenLines(),
    noteStartX: startX,
    endX: stave.getNoteEndX(),
  }));
  return { staves: staveLayouts, columnX: model.columns.length > 0 ? columnX : [], height };
}
