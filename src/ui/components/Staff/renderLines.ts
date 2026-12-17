/**
 * Draws parts with their own rhythms on separate staves (StaffModel.lines, M7c): a cantus firmus in whole
 * notes over or under a counterpoint in halves, quarters or tied halves. Bars are four beats; bar lines are
 * drawn, the time signature isn't (as in the species examples it's taught from).
 *
 * Each bar of each part is its own VexFlow stave, as wide as its busiest part needs (`lines.ts`), stretched
 * evenly to fill the width. The parts' voices are formatted together bar by bar, so notes sounding at once
 * line up and a long whole note never takes the space left over (formatting a whole line as one voice gave
 * the last bar half the staff).
 */
import {
  Accidental,
  Formatter,
  GhostNote,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Voice,
  type Note,
} from 'vexflow/bravura';
import { displayedAccidentals } from '../../../engine/notation';
import { samePitch, type Pitch } from '../../../engine/pitch';
import { barWidths, LINE_BEATS, linesHeight, LINES_HEAD } from './lines';
import type { LineNote, StaffLayout, StaffLine, StaffModel } from './types';
import { ACCIDENTAL_CODES, type Colours, keySpec, vexKey } from './vexCommon';

const TOP = 40;
const GAP = 100;
const LEFT = 10;
/** A key on the middle line of each clef, where rests sit. */
const MIDDLE_LINE = { treble: 'b/4', bass: 'd/3', alto: 'c/4', tenor: 'a/3' } as const;

/** A line's notes split into bars of four beats, each with its index in the line. */
function splitBars(line: StaffLine): { note: LineNote; index: number }[][] {
  const bars: { note: LineNote; index: number }[][] = [];
  let beat = 0;
  line.notes.forEach((note, index) => {
    const bar = Math.floor(beat / 4);
    (bars[bar] ??= []).push({ note, index });
    beat += LINE_BEATS[note.duration];
  });
  return bars;
}

export function renderLines(
  container: HTMLElement,
  model: StaffModel,
  lines: readonly StaffLine[],
  colours: Colours,
): StaffLayout {
  container.replaceChildren();
  const height = linesHeight(lines.length);
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(model.width, height);
  // VexFlow sizes the container to the drawing; a part staff can be wider than its box, which scrolls instead.
  container.style.width = '';
  const context = renderer.getContext();
  context.setFillStyle(colours.ink);
  context.setStrokeStyle(colours.ink);
  context.setFont('Academico', 12);
  if (lines.length === 0) return { staves: [], columnX: [], height };

  // Bar widths: what the busiest part needs, stretched to fill the staff; the first bar also has the clef.
  const natural = barWidths(lines);
  const room = model.width - LEFT * 2 - 10 - LINES_HEAD;
  const total = natural.reduce((a, b) => a + b, 0);
  const stretch = total > 0 ? Math.max(1, room / total) : 1;
  const widths = natural.map((w, b) => w * stretch + (b === 0 ? LINES_HEAD : 0));
  const xs = widths.map((_, b) => LEFT + 10 + widths.slice(0, b).reduce((a, w) => a + w, 0));

  const spec = keySpec(model);
  const staves = lines.map((line, index) =>
    widths.map((w, b) => {
      const stave = new Stave(xs[b] ?? 0, TOP + index * GAP, w);
      if (b === 0) {
        stave.addClef(line.clef);
        if (spec) stave.addKeySignature(spec);
      }
      stave.setContext(context).draw();
      if (b === 0) context.fillText(line.name, LEFT + 16, stave.getYForLine(0) - 16);
      return stave;
    }),
  );
  const firstBars = staves.map((row) => row[0] as Stave);
  const [top, bottom] = [firstBars[0] as Stave, firstBars.at(-1) as Stave];
  if (staves.length > 1) {
    for (const type of ['bracket', 'singleLeft'] as const) {
      new StaveConnector(top, bottom).setType(type).setContext(context).draw();
    }
  }
  // The first bar's notes start at the same x in all parts (their clefs may differ in width).
  const startX = Math.max(...firstBars.map((s) => s.getNoteStartX()));
  for (const s of firstBars) s.setNoteStartX(startX);

  const made = lines.map(() => [] as Note[]);
  const slots: { slot: number; note: Note }[] = [];
  const split = lines.map(splitBars);
  widths.forEach((_, b) => {
    const voices: { voice: Voice; part: number }[] = [];
    lines.forEach((line, part) => {
      const bar = split[part]?.[b] ?? [];
      if (bar.length === 0) return;
      const notes = bar.map(({ note: n, index }) => {
        const before = line.notes[index - 1];
        let note: Note;
        if (n.rest || !n.pitch) {
          // A rest, the cursor (a cross on the middle line), or a slot not written yet (space, no ink).
          note =
            n.rest || n.cursor
              ? new StaveNote({
                  keys: [`${MIDDLE_LINE[line.clef]}${n.cursor ? '/x2' : ''}`],
                  duration: `${n.duration}${n.rest ? 'r' : ''}`,
                  clef: line.clef,
                })
              : new GhostNote({ duration: n.duration });
          if ((n.rest || n.cursor) && n.mark)
            note.setStyle({ fillStyle: colours.marks[n.mark], strokeStyle: colours.marks[n.mark] });
        } else {
          const staveNote = new StaveNote({
            keys: [vexKey(n.pitch)],
            duration: n.duration,
            clef: line.clef,
          });
          staveNote.setLedgerLineStyle({ strokeStyle: colours.ink, fillStyle: colours.ink });
          const previous: Pitch | null = before?.pitch ?? null;
          // A note tied over from the one before doesn't repeat its accidental.
          const tiedOver = before?.tie && previous && samePitch(previous, n.pitch);
          const [symbol] = displayedAccidentals(
            [n.pitch],
            model.keySignature,
            previous ? [previous] : [],
          );
          if (symbol && !tiedOver)
            staveNote.addModifier(new Accidental(ACCIDENTAL_CODES[symbol] ?? 'n'), 0);
          const colour = n.mark ? colours.marks[n.mark] : colours.ink;
          staveNote.setStyle({ fillStyle: colour, strokeStyle: colour });
          note = staveNote;
        }
        made[part]?.push(note);
        if (n.slot !== undefined) slots.push({ slot: n.slot, note });
        return note;
      });
      const beats = bar.reduce((sum, { note: n }) => sum + LINE_BEATS[n.duration], 0);
      const voice = new Voice({ numBeats: beats, beatValue: 4 });
      voice.setMode(Voice.Mode.SOFT);
      voice.addTickables(notes);
      voices.push({ voice, part });
    });
    if (voices.length === 0) return;
    const bars = voices.map(({ part }) => staves[part]?.[b] as Stave);
    const formatter = new Formatter();
    for (const { voice } of voices) formatter.joinVoices([voice]);
    const first = bars[0] as Stave;
    formatter.format(
      voices.map((v) => v.voice),
      Math.max(10, first.getNoteEndX() - first.getNoteStartX() - 10),
    );
    voices.forEach(({ voice }, i) => {
      voice.draw(context, bars[i]);
    });
  });

  // Ties join a note to the next one of the same pitch, across the bar line between them.
  lines.forEach((line, part) => {
    const notes = made[part] ?? [];
    line.notes.forEach((n, i) => {
      const [from, to] = [notes[i], notes[i + 1]];
      const next = line.notes[i + 1];
      if (
        n.tie &&
        n.pitch &&
        next?.pitch &&
        samePitch(n.pitch, next.pitch) &&
        from instanceof StaveNote &&
        to instanceof StaveNote
      )
        new StaveTie({ firstNote: from, lastNote: to, firstIndexes: [0], lastIndexes: [0] })
          .setContext(context)
          .draw();
    });
  });

  const columnX: number[] = [];
  for (const { slot, note } of slots) columnX[slot] = note.getAbsoluteX() + 8;
  return {
    staves: firstBars.map((stave, index) => ({
      clef: lines[index]?.clef ?? 'treble',
      middleY: stave.getYForLine(2),
      lineSpacing: stave.getSpacingBetweenLines(),
      noteStartX: startX,
      endX: (staves[index]?.at(-1) ?? stave).getNoteEndX(),
    })),
    columnX,
    height,
  };
}
