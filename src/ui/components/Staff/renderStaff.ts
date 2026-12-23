/**
 * Draws a StaffModel with VexFlow (SVG). With `renderLines.ts` and `vexCommon.ts`, the only modules that
 * import VexFlow, loaded on demand by Staff.tsx so the ~1 MB library and its music font aren't in the first
 * download.
 *
 * Notation decisions (which accidentals to print, which staff a note goes on) come from the engine
 * (`engine/notation.ts`); this file only translates them into VexFlow objects.
 */
import {
  Accidental,
  BarNote,
  Beam,
  Dot,
  Formatter,
  GhostNote,
  MultiMeasureRest,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Tuplet,
  Voice,
  type Note,
} from 'vexflow/bravura';
import {
  barAccidentals,
  type Clef,
  displayedAccidentals,
  latestPitches,
  splitGrandStaff,
  sortForStaff,
} from '../../../engine/notation';
import { type Pitch, pitchToMidi } from '../../../engine/pitch';
import type { VoiceName } from '../../../engine/voiceLeading';
import {
  bars,
  beamGroups,
  formatTimeSignature,
  type RhythmEvent,
  tupletGroups,
} from '../../../engine/rhythm';
import type {
  NoteMark,
  StaffColumn,
  StaffLayout,
  StaffModel,
  StaveLayout,
  StaffNote,
} from './types';
import { parseMarkings } from '../../../engine/markings';
import { renderLines } from './renderLines';
import { addArticulations, BARLINES, barSignBefore, drawMarkings } from './renderMarkings';
import { ACCIDENTAL_CODES, type Colours, keySpec, vexKey } from './vexCommon';

const STAVE_GAP = 90;
const TOP = 30;
const LEFT = 10;

export type { Colours };

function makeNote(
  notes: readonly StaffNote[],
  clef: Clef,
  model: StaffModel,
  colours: Colours,
  previous: readonly Pitch[],
): Note {
  if (notes.length === 0) return new GhostNote({ duration: 'w' });
  return makeStaveNote(notes, clef, model, colours, previous);
}

/** VexFlow draws stems black unless they have a style of their own, which disappears on the dark theme. */
function inkStem(note: StaveNote, colours: Colours) {
  note.setStemStyle({ fillStyle: colours.ink, strokeStyle: colours.ink });
}

/** A note or chord (at least one note), as a whole note unless a duration is given. */
function makeStaveNote(
  notes: readonly StaffNote[],
  clef: Clef,
  model: StaffModel,
  colours: Colours,
  previous: readonly Pitch[],
  duration?: { value: string; dots: number },
  /** The signs to print, by pitch, instead of working them out from `previous`. */
  signs?: ReadonlyMap<Pitch, string | null>,
): StaveNote {
  const sorted = sortForStaff(notes.map((n) => n.pitch));
  const ordered = sorted.map((p) => notes.find((n) => n.pitch === p) as StaffNote);
  const note = new StaveNote({
    keys: sorted.map(vexKey),
    duration: duration?.value ?? 'w',
    dots: duration?.dots ?? 0,
    clef,
    // Stems point towards the middle of the staff, as lesson 1.1 teaches.
    autoStem: duration !== undefined,
  });
  // VexFlow draws ledger lines grey by default, which disappears on the dark theme.
  note.setLedgerLineStyle({ strokeStyle: colours.ink, fillStyle: colours.ink });
  inkStem(note, colours);
  // `previous`: the column before, so a note returning to the signature after an altered one shows ♮.
  const symbols = signs
    ? sorted.map((p) => signs.get(p) ?? null)
    : displayedAccidentals(sorted, model.keySignature, previous);
  symbols.forEach((symbol, index) => {
    if (symbol) note.addModifier(new Accidental(ACCIDENTAL_CODES[symbol] ?? 'n'), index);
  });
  ordered.forEach((n, index) => {
    const colour = n.mark ? colours.marks[n.mark] : colours.ink;
    note.setKeyStyle(index, { fillStyle: colour, strokeStyle: colour });
  });
  return note;
}

/** A key on the middle line of each clef: where rests and rhythm-only notes sit. */
const MIDDLE_LINE: Record<Clef, string> = { treble: 'b/4', bass: 'd/3', alto: 'c/4', tenor: 'a/3' };
const QUARTER = { value: 'q', dots: 0 } as const;

function styleAll(note: StaveNote, colour: string) {
  note.setStyle({ fillStyle: colour, strokeStyle: colour });
}

/**
 * A note or rest with a duration (M5). Pitches come from the column, except on rhythm-only staffs, where
 * every note sits on the one line. Dots are added as modifiers (VexFlow counts them in the ticks too).
 */
function makeRhythmNote(
  column: StaffColumn,
  notes: readonly StaffNote[],
  clef: Clef,
  model: StaffModel,
  colours: Colours,
  previous: readonly Pitch[],
  signs?: ReadonlyMap<Pitch, string | null>,
): Note {
  const d = column.duration ?? QUARTER;
  const rhythmOnly = model.rhythm?.rhythmOnly === true;
  const silent = column.rest === true || (!rhythmOnly && notes.length === 0);
  // The other staff of a grand staff has this column's notes, or (no duration) it's StaffEntry's free
  // slot for the next note: keep the space, draw nothing.
  if ((silent && !column.rest) || column.duration === undefined) {
    return new GhostNote({ duration: d.value, dots: d.dots });
  }
  let note: StaveNote;
  if (column.rest || rhythmOnly) {
    note = new StaveNote({
      keys: [MIDDLE_LINE[clef]],
      duration: `${d.value}${column.rest ? 'r' : ''}`,
      dots: d.dots,
      clef,
      ...(rhythmOnly ? { stemDirection: 1 } : {}),
    });
    if (column.mark) styleAll(note, colours.marks[column.mark]);
    else inkStem(note, colours);
  } else {
    note = makeStaveNote(notes, clef, model, colours, previous, d, signs);
  }
  for (let i = 0; i < d.dots; i++) Dot.buildAndAttach([note], { all: true });
  return note;
}

/** The two voices of each staff in four-part writing: the upper one has its stems up. */
const SATB_VOICES: Record<'treble' | 'bass', readonly [VoiceName, VoiceName]> = {
  treble: ['soprano', 'alto'],
  bass: ['tenor', 'bass'],
};

/** A four-part voice's note as it sounds: its pitch, or its non-chord tone and chord tone in the order they come. */
function inOrder({ pitch, nct }: StaffNote): [Pitch, Pitch?] {
  if (!nct) return [pitch];
  return nct.onBeat ? [nct.pitch, pitch] : [pitch, nct.pitch];
}

/**
 * What each four-part column's notes read their accidentals against: these staves have no bar lines, so every earlier
 * line and space counts. A voice's second eighth also follows this column's first notes, and sounds with the other
 * second eighths.
 */
function satbPrevious(columns: readonly StaffColumn[]): { first: Pitch[]; second: Pitch[] }[] {
  const sounded: Pitch[][] = [];
  return columns.map((column) => {
    const order = column.notes.map(inOrder);
    const second = order.flatMap(([, p]) => (p ? [p] : []));
    const before = latestPitches(sounded);
    sounded.push(order.map(([p]) => p));
    const previous = { first: before, second: [...latestPitches(sounded), ...second] };
    sounded.push(second);
    return previous;
  });
}

/**
 * One voice of a four-part column: a quarter note, or two eighths when it has a non-chord tone (M7b), its
 * stems up or down; a ghost note keeps the space when the voice has no note yet.
 */
function makeSatbNotes(
  column: StaffColumn,
  voice: VoiceName,
  up: boolean,
  clef: Clef,
  model: StaffModel,
  colours: Colours,
  previous: { first: readonly Pitch[]; second: readonly Pitch[] },
): { notes: Note[]; eighths: StaveNote[] | null } {
  const n = column.notes.find((x) => x.voice === voice);
  if (!n) return { notes: [new GhostNote({ duration: 'q' })], eighths: null };
  const make = (
    pitch: Pitch,
    duration: string,
    mark: NoteMark | undefined,
    before: readonly Pitch[],
  ) => {
    const note = new StaveNote({
      keys: [vexKey(pitch)],
      duration,
      clef,
      stemDirection: up ? 1 : -1,
    });
    note.setLedgerLineStyle({ strokeStyle: colours.ink, fillStyle: colours.ink });
    const [symbol] = displayedAccidentals([pitch], model.keySignature, before);
    if (symbol) note.addModifier(new Accidental(ACCIDENTAL_CODES[symbol] ?? 'n'), 0);
    styleAll(note, mark ? colours.marks[mark] : colours.ink);
    return note;
  };
  if (!n.nct) return { notes: [make(n.pitch, 'q', n.mark, previous.first)], eighths: null };
  const nct = { pitch: n.nct.pitch, mark: n.nct.mark ?? n.mark };
  const chord = { pitch: n.pitch, mark: n.mark };
  const [first, second] = n.nct.onBeat ? [nct, chord] : [chord, nct];
  const eighths = [
    make(first.pitch, '8', first.mark, previous.first),
    make(second.pitch, '8', second.mark, previous.second),
  ];
  return { notes: eighths, eighths };
}

/** A stem's usual length, the shortest that still clears its notehead with a beam, and the room between. */
const STEM = { usual: 35, shortest: 12, apart: 4 };

/**
 * When the alto and the tenor both split a beat into eighths, the alto's beam hangs below its notes and the
 * tenor's rises above them, into the same space between the staves; with full stems the two beams cross and
 * read as one group of four (review of M7b). So both get flat beams on shorter stems, as long as they can be
 * up to the usual length, the alto's beam staying above the tenor's.
 */
function separateInnerBeams(alto: readonly StaveNote[], tenor: readonly StaveNote[]): void {
  const lowestAlto = Math.max(...alto.flatMap((n) => n.getYs()));
  const highestTenor = Math.min(...tenor.flatMap((n) => n.getYs()));
  const stem = Math.max(
    STEM.shortest,
    Math.min(STEM.usual, (highestTenor - lowestAlto - STEM.apart) / 2),
  );
  for (const notes of [alto, tenor]) {
    const beam = notes[0]?.getBeam();
    if (!(beam instanceof Beam)) continue;
    // Formatting may have laid the beam out already (its bounding box): undo that, then shorten the stems.
    beam.resetLayout();
    for (const n of notes) {
      n.setStemLength(stem);
      n.getStem()?.setExtension(n.getStemExtension());
    }
    beam.renderOptions.flatBeams = true;
    // VexFlow keeps a flat beam this far past the outermost notehead, plus 1.5 beam widths for one beam.
    beam.renderOptions.minFlatBeamOffset = stem - 1.5 * beam.renderOptions.beamWidth;
  }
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
  if (model.lines) return renderLines(container, model, model.lines, colours);
  container.replaceChildren();
  const grand = model.clef === 'grand';
  const clefs: Clef[] = grand ? ['treble', 'bass'] : [model.clef as Clef];
  // A rhythm-only staff has one line and no ledger lines: it needs less room below.
  const height = model.rhythm?.rhythmOnly ? TOP + 90 : TOP + clefs.length * STAVE_GAP + 60;
  const renderer = new Renderer(container as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(model.width, height);
  // VexFlow pins the box to the drawing's width; let it keep its own, so that it can shrink, or scroll a wider drawing.
  container.style.width = '';
  const context = renderer.getContext();
  context.setFillStyle(colours.ink);
  context.setStrokeStyle(colours.ink);

  const spec = keySpec(model);
  const markings =
    model.rhythm?.markings && !grand ? parseMarkings(model.rhythm.markings) : undefined;
  const staveWidth = model.width - LEFT * 2;
  const staves = clefs.map((clef, index) => {
    const stave = new Stave(
      LEFT + (grand ? 20 : 0),
      TOP + index * STAVE_GAP,
      staveWidth - (grand ? 20 : 0),
    );
    if (model.rhythm?.rhythmOnly) {
      stave.addClef('percussion');
      stave.setConfigForLines([0, 1, 2, 3, 4].map((line) => ({ visible: line === 2 })));
    } else {
      stave.addClef(clef, 'default', markings?.clef8 ? '8vb' : undefined);
      if (spec) stave.addKeySignature(spec);
    }
    const ts = model.rhythm?.timeSignature;
    if (ts && !model.rhythm?.hideTimeSignature)
      stave.addTimeSignature(ts.symbol ?? formatTimeSignature(ts));
    if (markings) {
      if (barSignBefore(markings, 0) === 'repeat-start')
        stave.setBegBarType(BARLINES['repeat-start']);
      const end = barSignBefore(markings, model.columns.length);
      if (end) stave.setEndBarType(BARLINES[end]);
    }
    stave.setContext(context).draw();
    return stave;
  });
  const [first, last] = [staves[0] as Stave, staves[staves.length - 1] as Stave];
  if (grand) {
    for (const type of ['brace', 'singleLeft'] as const) {
      new StaveConnector(first, last).setType(type).setContext(context).draw();
    }
  }

  if (model.rhythm?.restBars) {
    const n = model.rhythm.restBars;
    new MultiMeasureRest(n, { numberOfMeasures: n }).setStave(first).setContext(context).draw();
  }

  const rhythmic = model.columns.some((c) => c.duration);
  const columns = model.columns.length > 0 ? model.columns : [{ notes: [] }];
  const events: RhythmEvent[] = columns.map((c) => ({
    duration: c.duration ?? QUARTER,
    ...(c.rest ? { rest: true } : {}),
    ...(c.tie ? { tie: true } : {}),
  }));
  const ts = model.rhythm?.timeSignature;
  const barStarts = new Set(
    rhythmic && ts
      ? bars(events, ts, model.rhythm?.pickup)
          .slice(1)
          .map((b) => b[0] ?? -1)
      : [],
  );

  // Four-part writing (M7): two voices per staff, each its own VexFlow voice.
  const satb = grand && columns.some((c) => c.notes.some((n) => n.voice));
  if (satb) {
    const previous = satbPrevious(columns);
    const beams: Beam[] = [];
    const ties: StaveTie[] = [];
    // The alto's and tenor's eighths in each column: their beams point at each other (review of M7b).
    const inner: { alto?: StaveNote[]; tenor?: StaveNote[] }[] = columns.map(() => ({}));
    const voices = clefs.flatMap((clef, index) =>
      SATB_VOICES[clef as 'treble' | 'bass'].map((name, k) => {
        const perColumn = columns.map((column, i) =>
          makeSatbNotes(
            column,
            name,
            k === 0,
            clef,
            model,
            colours,
            previous[i] ?? { first: [], second: [] },
          ),
        );
        perColumn.forEach(({ notes: group, eighths }, i) => {
          if (eighths) beams.push(new Beam(eighths));
          if (eighths && (name === 'alto' || name === 'tenor')) {
            const pair = inner[i];
            if (pair) pair[name] = eighths;
          }
          // A suspension: the note held over from the chord before is tied to it.
          const n = columns[i]?.notes.find((x) => x.voice === name);
          const before = columns[i - 1]?.notes.find((x) => x.voice === name);
          const last = perColumn[i - 1]?.notes.at(-1);
          const held = before?.nct && !before.nct.onBeat ? before.nct.pitch : before?.pitch;
          if (n?.nct?.onBeat && held && last && pitchToMidi(held) === pitchToMidi(n.nct.pitch)) {
            ties.push(
              new StaveTie({
                firstNote: last,
                lastNote: group[0],
                firstIndexes: [0],
                lastIndexes: [0],
              }),
            );
          }
        });
        const notes = perColumn.flatMap((g) => g.notes);
        const starts = perColumn.map((g) => g.notes[0] as Note);
        const voice = new Voice({ numBeats: columns.length, beatValue: 4 });
        voice.addTickables(notes);
        return { voice, notes, starts, stave: index };
      }),
    );
    const startX = Math.max(...staves.map((s) => s.getNoteStartX()));
    for (const s of staves) s.setNoteStartX(startX);
    const formatter = new Formatter();
    staves.forEach((_, index) => {
      formatter.joinVoices(voices.filter((v) => v.stave === index).map((v) => v.voice));
    });
    formatter.format(
      voices.map((v) => v.voice),
      Math.max(40, first.getNoteEndX() - startX - 20),
    );
    for (const v of voices) v.voice.draw(context, staves[v.stave]);
    // Beams lay out as they draw, once the notes have their places: keep the inner voices' apart first.
    for (const pair of inner)
      if (pair.alto && pair.tenor) separateInnerBeams(pair.alto, pair.tenor);
    for (const b of beams) b.setContext(context).draw();
    for (const t of ties) t.setContext(context).draw();
    const columnX = (voices[0]?.starts ?? []).map((t) => t.getAbsoluteX() + 8);
    return {
      staves: staves.map((stave, index) => ({
        clef: clefs[index] as Clef,
        middleY: stave.getYForLine(2),
        lineSpacing: stave.getSpacingBetweenLines(),
        noteStartX: startX,
        endX: stave.getNoteEndX(),
      })),
      columnX: model.columns.length > 0 ? columnX : [],
      height,
    };
  }

  /** With bar-long accidentals, each column's signs. */
  const carried = model.rhythm?.carryAccidentals
    ? barAccidentals(
        columns.map((c) => (c.rest ? [] : c.notes.map((n) => n.pitch))),
        barStarts,
        model.keySignature,
      ).map((signs, i) => new Map(signs.map((s, k) => [columns[i]?.notes[k]?.pitch as Pitch, s])))
    : undefined;

  /** Per staff: every column's note, and the tickables with bar lines between bars. */
  const parts = clefs.map((clef) => {
    const notes = columns.map((column, i) => {
      const part = partFor(column, clef, grand);
      // With bar lines, the column before. Without them nothing cancels a sign, so every earlier line and space counts:
      // the F after F♯ G♯ A G needs its ♮.
      const previous = rhythmic
        ? (columns[i - 1]?.notes ?? []).map((n) => n.pitch)
        : latestPitches(columns.slice(0, i).map((c) => c.notes.map((n) => n.pitch)));
      return rhythmic
        ? makeRhythmNote(column, part, clef, model, colours, previous, carried?.[i])
        : makeNote(part, clef, model, colours, previous);
    });
    const tickables: Note[] = [];
    notes.forEach((n, i) => {
      const sign = markings && i > 0 ? barSignBefore(markings, i) : undefined;
      if (sign) tickables.push(new BarNote(BARLINES[sign]));
      else if (barStarts.has(i)) tickables.push(new BarNote());
      tickables.push(n);
    });
    if (markings) addArticulations(notes, markings, colours);
    return { clef, notes, tickables };
  });

  // Beams and tuplets are made before formatting: they change stems, flags and spacing.
  const beams: Beam[] = [];
  const tuplets: Tuplet[] = [];
  if (rhythmic) {
    const groups = model.rhythm?.beams ?? (ts ? beamGroups(events, ts, model.rhythm?.pickup) : []);
    for (const { notes } of parts) {
      for (const group of groups) {
        const members = group
          .map((i) => notes[i])
          .filter((n): n is StaveNote => n instanceof StaveNote && !n.isRest());
        // A beamed group's stems all go one way, by where its notes sit.
        if (members.length > 1) beams.push(new Beam(members, !model.rhythm?.rhythmOnly));
      }
      for (const g of tupletGroups(events)) {
        const members = notes.slice(g.start, g.end + 1);
        tuplets.push(
          new Tuplet(members, {
            numNotes: g.tuplet.actual,
            notesOccupied: g.tuplet.normal,
            bracketed: !groups.some((b) => b[0] === g.start && b.at(-1) === g.end),
          }),
        );
      }
    }
  }

  const voices = parts.map(({ tickables }) => {
    const voice = new Voice({ numBeats: 4 * columns.length, beatValue: 4 });
    if (rhythmic) voice.setMode(Voice.Mode.SOFT);
    voice.addTickables(tickables);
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
  for (const b of beams) b.setContext(context).draw();
  for (const t of tuplets) t.setContext(context).draw();
  if (rhythmic) {
    for (const { notes } of parts) {
      columns.forEach((c, i) => {
        const [from, to] = [notes[i], notes[i + 1]];
        if (!c.tie || !(from instanceof StaveNote) || !(to instanceof StaveNote)) return;
        const indexes = from.getKeys().map((_, k) => k);
        new StaveTie({ firstNote: from, lastNote: to, firstIndexes: indexes, lastIndexes: indexes })
          .setContext(context)
          .draw();
      });
    }
  }

  if (markings) drawMarkings(context, first, parts[0]?.notes ?? [], markings);

  const columnX = (parts[0]?.notes ?? []).map((t) => t.getAbsoluteX() + 8);
  const staveLayouts: StaveLayout[] = staves.map((stave, index) => ({
    clef: clefs[index] as Clef,
    middleY: stave.getYForLine(2),
    lineSpacing: stave.getSpacingBetweenLines(),
    noteStartX: startX,
    endX: stave.getNoteEndX(),
  }));
  return { staves: staveLayouts, columnX: model.columns.length > 0 ? columnX : [], height };
}
