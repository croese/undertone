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
  Annotation,
  Beam,
  Dot,
  Formatter,
  GhostNote,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Stem,
  Voice,
  type Note,
} from 'vexflow/bravura';
import {
  type Clef,
  displayedAccidentals,
  sortForStaff,
  staffPosition,
  stemDirection,
} from '../../../engine/notation';
import { samePitch, type Pitch } from '../../../engine/pitch';
import {
  barWidths,
  lineBeats,
  linesHead,
  linesHeight,
  nameWidth,
  SYSTEM_GAP,
  systems,
} from './lines';
import type { LineNote, StaffLayout, StaffLine, StaffModel } from './types';
import { ACCIDENTAL_CODES, type Colours, keySpec, vexKey } from './vexCommon';

const TOP = 40;
const GAP = 100;
/** How far a label over the notes stays above the stave's top line. */
const LABEL_CLEARANCE = 6;
const LEFT = 10;
/** A key on the middle line of each clef, where rests sit. */
const MIDDLE_LINE = { treble: 'b/4', bass: 'd/3', alto: 'c/4', tenor: 'a/3' } as const;

/** VexFlow's stem direction for one voice's notes on a staff (`stemDirection`). */
const stemFor = (pitches: readonly Pitch[], clef: Clef) =>
  stemDirection(pitches.map((p) => staffPosition(p, clef))) === 'up' ? Stem.UP : Stem.DOWN;

/** A line's notes split into bars of four beats, each with its index in the line. */
function splitBars(line: StaffLine): { note: LineNote; index: number }[][] {
  const bars: { note: LineNote; index: number }[][] = [];
  let beat = 0;
  line.notes.forEach((note, index) => {
    const bar = Math.floor(beat / 4);
    (bars[bar] ??= []).push({ note, index });
    beat += lineBeats(note);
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
  const natural = barWidths(lines);
  const rows = systems(natural.length, model.barsPerSystem);
  const height = linesHeight(lines.length, rows.length);
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(model.width, height);
  // VexFlow sizes the container to the drawing; a part staff can be wider than its box, which scrolls instead.
  container.style.width = '';
  const context = renderer.getContext();
  context.setFillStyle(colours.ink);
  context.setStrokeStyle(colours.ink);
  context.setFont('Academico', 12);
  if (lines.length === 0) return { staves: [], columnX: [], height };

  // Bar widths: what the busiest part needs, stretched to fill each system; a system's first bar also has the
  // clef (M8b: parts wrap onto a new system every `barsPerSystem` bars).
  const head = linesHead(lines);
  const room = model.width - LEFT * 2 - 10 - head;
  const widths: number[] = [];
  const xs: number[] = [];
  const systemOf: number[] = [];
  rows.forEach(([first, end], system) => {
    const bars = natural.slice(first, end);
    const total = bars.reduce((a, b) => a + b, 0);
    const stretch = total > 0 ? Math.max(1, room / total) : 1;
    let x = LEFT + 10;
    bars.forEach((w, i) => {
      const width = w * stretch + (i === 0 ? head : 0);
      widths.push(width);
      xs.push(x);
      systemOf.push(system);
      x += width;
    });
  });
  const firstOfSystem = new Set(rows.map(([first]) => first));
  const systemTop = (system: number) => TOP + system * (lines.length * GAP + SYSTEM_GAP);

  const spec = keySpec(model);
  const staves = lines.map((line, index) =>
    widths.map((w, b) => {
      const system = systemOf[b] ?? 0;
      const stave = new Stave(xs[b] ?? 0, systemTop(system) + index * GAP, w);
      if (firstOfSystem.has(b)) {
        stave.addClef(line.clef);
        if (spec) stave.addKeySignature(spec);
      }
      stave.setContext(context).draw();
      // The name sits clear of the treble clef's curl, which rises about two spaces above the stave.
      if (b === 0) context.fillText(line.name, LEFT + 16, stave.getYForLine(0) - 26);
      return stave;
    }),
  );
  const firstBars = staves.map((row) => row[0] as Stave);
  // The first bar's notes start at the same x in all parts (their clefs may differ in width), after the parts'
  // names; a later system's, after its clefs.
  const startX = Math.max(
    ...firstBars.map((s) => s.getNoteStartX()),
    LEFT + 16 + Math.max(0, ...lines.map((l) => nameWidth(l.name))) + 6,
  );
  for (const [first] of rows) {
    const column = staves.map((row) => row[first] as Stave);
    const [top, bottom] = [column[0] as Stave, column.at(-1) as Stave];
    if (column.length > 1) {
      for (const type of ['bracket', 'singleLeft'] as const) {
        new StaveConnector(top, bottom).setType(type).setContext(context).draw();
      }
    }
    const x = first === 0 ? startX : Math.max(...column.map((s) => s.getNoteStartX()));
    for (const s of column) s.setNoteStartX(x);
  }

  const made = lines.map(() => [] as Note[]);
  const beams: Beam[] = [];
  /** The bar's labels over notes, lifted clear of the stave once formatted. */
  const above: { label: Annotation; note: StaveNote }[] = [];
  const slots: { slot: number; note: Note }[] = [];
  const split = lines.map(splitBars);
  widths.forEach((_, b) => {
    const voices: { voice: Voice; part: number }[] = [];
    // VexFlow wants every voice in a bar to last as long as the others, so a part that stops sooner (a motive
    // over its augmentation) gets the longest one's length, left unfilled.
    const beats = Math.max(
      ...split.map((bars) => (bars[b] ?? []).reduce((sum, { note }) => sum + lineBeats(note), 0)),
    );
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
                  dots: n.dots ?? 0,
                  clef: line.clef,
                })
              : new GhostNote({ duration: `${n.duration}${n.dots ? 'd' : ''}` });
          if ((n.rest || n.cursor) && n.mark)
            note.setStyle({ fillStyle: colours.marks[n.mark], strokeStyle: colours.marks[n.mark] });
        } else {
          // Each part is one voice on its own staff: stems go by where the note sits (a beamed group's are set
          // together below).
          const chord = sortForStaff([n.pitch, ...(n.also ?? [])]);
          const staveNote = new StaveNote({
            keys: chord.map(vexKey),
            duration: n.duration,
            dots: n.dots ?? 0,
            clef: line.clef,
            stemDirection: stemFor(chord, line.clef),
          });
          staveNote.setLedgerLineStyle({ strokeStyle: colours.ink, fillStyle: colours.ink });
          const previous: Pitch[] = before?.pitch ? [before.pitch, ...(before.also ?? [])] : [];
          const symbols = displayedAccidentals(chord, model.keySignature, previous);
          chord.forEach((pitch, k) => {
            const symbol = symbols[k];
            // A note tied over from the one before doesn't repeat its accidental.
            const tiedOver = before?.tie && previous.some((q) => samePitch(q, pitch));
            if (symbol && !tiedOver)
              staveNote.addModifier(new Accidental(ACCIDENTAL_CODES[symbol] ?? 'n'), k);
          });
          const colour = n.mark ? colours.marks[n.mark] : colours.ink;
          staveNote.setStyle({ fillStyle: colour, strokeStyle: colour });
          note = staveNote;
        }
        if (n.dots && note instanceof StaveNote) Dot.buildAndAttach([note], { all: true });
        // Labels over and under a note (M8a): an NCT's name, a chord's Roman numeral.
        if (note instanceof StaveNote) {
          for (const [text, where] of [
            [n.above, Annotation.VerticalJustify.TOP],
            [n.below, Annotation.VerticalJustify.BOTTOM],
          ] as const) {
            if (!text) continue;
            const label = new Annotation(text).setFont('Arial', 12).setVerticalJustification(where);
            label.setStyle({ fillStyle: colours.ink, strokeStyle: colours.ink });
            note.addModifier(label, 0);
            if (where === Annotation.VerticalJustify.TOP) above.push({ label, note });
          }
        }
        made[part]?.push(note);
        if (n.slot !== undefined) slots.push({ slot: n.slot, note });
        return note;
      });
      // Eighths and sixteenths are beamed by the beat (before formatting: beams change stems and spacing).
      let beat = 0;
      let group: StaveNote[] = [];
      let groupPitches: Pitch[] = [];
      let groupBeat = -1;
      const flush = () => {
        if (group.length > 1) {
          // One direction for the whole group, from the note farthest from the middle line.
          const direction = stemFor(groupPitches, line.clef);
          for (const note of group) note.setStemDirection(direction);
          beams.push(new Beam(group));
        }
        group = [];
        groupPitches = [];
      };
      bar.forEach(({ note: n }, i) => {
        const note = notes[i];
        const beamable =
          (n.duration === '8' || n.duration === '16') && !n.rest && note instanceof StaveNote;
        if (!beamable || Math.floor(beat) !== groupBeat) flush();
        if (beamable) {
          group.push(note);
          if (n.pitch) groupPitches.push(n.pitch, ...(n.also ?? []));
          groupBeat = Math.floor(beat);
        }
        beat += lineBeats(n);
      });
      flush();
      // Counted in sixteenths: a bar that stops part-way through a beat (2½ beats) is still whole ones.
      const voice = new Voice({ numBeats: beats * 4, beatValue: 16 });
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
    // A label over a note in the stave (a cadence over a whole note) would sit on the top line: lift it clear.
    voices.forEach(({ voice }, i) => {
      const stave = bars[i];
      if (!stave) return;
      for (const t of voice.getTickables()) t.setStave(stave);
    });
    for (const { label, note } of above.splice(0)) {
      // Over a stem going up VexFlow already sets the label above the stem.
      if (note.hasStem() && note.getStemDirection() === Stem.UP) continue;
      const stave = note.checkStave();
      const noteTop = Math.min(...note.getYs());
      const needed = Math.ceil((noteTop - stave.getYForLine(0) + LABEL_CLEARANCE) / 10) - 1;
      // The line the formatter gave it (VexFlow has no getter; it's a protected field).
      const given = (label as unknown as { textLine: number }).textLine;
      if (needed > given) label.setTextLine(needed);
    }
    voices.forEach(({ voice }, i) => {
      voice.draw(context, bars[i]);
    });
  });
  for (const beam of beams) beam.setContext(context).draw();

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
      endX: (staves[index]?.[(rows[0]?.[1] ?? 1) - 1] ?? stave).getNoteEndX(),
    })),
    columnX,
    height,
  };
}
