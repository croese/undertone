/**
 * StaffEntry's editing state as a pure reducer: columns of notes (a note or chord each), a selected
 * note, and an undo stack. All the click/key/MIDI handlers in StaffEntry.tsx turn into these actions,
 * so the editing rules are tested without a DOM.
 *
 * Spelling rules come from the engine: clicks use the key signature (`pitchAtPosition`), MIDI uses
 * PLAN §5 context spelling (`spellNotes`), and "respell" cycles through `midiToPitchCandidates`.
 *
 * Rhythm (M5b, with `EntryContext.rhythm`): every column also has a duration, a rest flag and a tie, kept
 * in `rhythm` beside `columns` (same index). New notes take the *input value* (picked with the palette or
 * number keys, as in notation programs). On a rhythm-only staff the pitch doesn't matter: each column
 * holds one placeholder note, a number key adds a note of that value, and Space or a played key adds
 * another of the same. A rest keeps its column's notes, so turning the rest off brings them back.
 */
import type { KeyContext } from '../../../engine/key';
import {
  type Clef,
  clefRange,
  pitchAtPosition,
  sortForStaff,
  staffPosition,
} from '../../../engine/notation';
import {
  MAX_ACCIDENTAL,
  type Letter,
  midiToPitchCandidates,
  type Pitch,
  type PitchName,
  pitchToMidi,
  samePitch,
  samePitchName,
  staffStep,
} from '../../../engine/pitch';
import {
  DUPLET,
  type Duration,
  meterOf,
  type NoteValue,
  type RhythmEvent,
  type TimeSignature,
  TRIPLET,
} from '../../../engine/rhythm';
import { spellNotes } from '../../../engine/spelling';

export interface Selection {
  column: number;
  /** Index into that column's notes (kept sorted lowest first). */
  note: number;
}

/** A column's rhythm (M5b). */
export interface ColumnRhythm {
  duration: Duration;
  rest?: boolean;
  /** Tied to the next column. */
  tie?: boolean;
}

/** The value new notes get: a note value, in a tuplet or not (triplet, or duplet in compound meters). */
export interface RhythmInput {
  value: NoteValue;
  tuplet: boolean;
}

interface Snapshot {
  columns: Pitch[][];
  rhythm: ColumnRhythm[];
}

export interface EntryState {
  columns: Pitch[][];
  /** Each column's rhythm, by index (empty unless the context has `rhythm`). */
  rhythm: ColumnRhythm[];
  /** The column new notes go into. Always valid when columns exist (0 when empty). */
  column: number;
  selected: Selection | null;
  input: RhythmInput;
  undo: Snapshot[];
  redo: Snapshot[];
}

export interface RhythmContext {
  timeSignature: TimeSignature;
  /** A one-line staff: durations only. */
  rhythmOnly: boolean;
}

export interface EntryContext {
  /** The clef letter keys and arrows work in (the treble for a grand staff). */
  clef: Clef;
  key?: KeyContext;
  /** Most notes allowed in one column (e.g. 1 for single-note answers). */
  maxNotesPerColumn: number;
  /** Most columns allowed. */
  maxColumns: number;
  /** Write rhythm too (M5b). */
  rhythm?: RhythmContext;
  /** The first columns can't be changed or cleared, nor can their rhythm (M10: the given start of a line). */
  lockedColumns?: number;
  /** Spell played notes like these when they sound the same, in any octave. */
  playedAs?: readonly PitchName[];
}

/** The played note spelled like the first of `names` with its pitch class, if there is one. */
function spellAs(played: Pitch, names: readonly PitchName[]): Pitch {
  const midi = pitchToMidi(played);
  for (const name of names) {
    const match = midiToPitchCandidates(midi).find((c) => samePitchName(c, name));
    if (match) return match;
  }
  return played;
}

/** Where a rhythm-only staff's notes sit (any pitch would do: only durations count). */
export const RHYTHM_PITCH: Pitch = { letter: 'B', accidental: 0, octave: 4 };

export type EntryAction =
  /** A click on a line or space. `clef` is the clicked staff's clef (grand staff: treble or bass). */
  | { type: 'toggleAt'; column: number; position: number; clef?: Clef }
  | { type: 'addLetter'; letter: Letter }
  | { type: 'addMidi'; midis: number[] }
  | { type: 'moveStep'; delta: number }
  | { type: 'moveOctave'; delta: number }
  | { type: 'accidental'; change: number }
  | { type: 'natural' }
  | { type: 'respell' }
  /** Spell the selected note this way (same sound only; the two-step spelling buttons). */
  | { type: 'spell'; pitch: Pitch }
  | { type: 'deleteSelected' }
  | { type: 'newColumn' }
  | { type: 'selectColumn'; delta: number }
  | { type: 'selectNote'; delta: number }
  | { type: 'clear' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'set'; columns: Pitch[][] }
  /**
   * Rhythm (M5b). `duration`: pick the input value; on a rhythm-only staff, also add a note of it after
   * the selected one (or at the end); otherwise also give it to the selected column.
   */
  | { type: 'duration'; value: NoteValue }
  /** The selected column: add a dot (a second, then none), make it a rest or a note, tie it to the next. */
  | { type: 'dot' }
  | { type: 'rest' }
  | { type: 'tie' }
  /** Turn tuplet input (triplets; duplets in compound meters) on or off for new notes. */
  | { type: 'tuplet' };

export const DEFAULT_INPUT: RhythmInput = { value: 'q', tuplet: false };

/**
 * The starting state: `columns` of notes, or for a rhythm-only staff the `events` (given notes and rests).
 * With `events`, each column gets that event's rhythm.
 */
export function initialEntry(columns: Pitch[][] = [], events?: readonly RhythmEvent[]): EntryState {
  const cols = events && columns.length === 0 ? events.map(() => [RHYTHM_PITCH]) : columns;
  const rhythm = (events ?? []).map(toColumnRhythm);
  return {
    columns: cols,
    rhythm,
    column: Math.max(0, cols.length - 1),
    selected: null,
    input: DEFAULT_INPUT,
    undo: [],
    redo: [],
  };
}

function toColumnRhythm(e: RhythmEvent): ColumnRhythm {
  return {
    duration: e.duration,
    ...(e.rest ? { rest: true } : {}),
    ...(e.tie ? { tie: true } : {}),
  };
}

const UNDO_LIMIT = 100;

/** Apply a change to the columns, recording undo and keeping columns sorted. */
function commit(
  state: EntryState,
  columns: Pitch[][],
  column: number,
  selected: Selection | null,
  rhythm: ColumnRhythm[] = state.rhythm,
): EntryState {
  return {
    ...state,
    columns,
    rhythm,
    column,
    selected,
    undo: [...state.undo, { columns: state.columns, rhythm: state.rhythm }].slice(-UNDO_LIMIT),
    redo: [],
  };
}

/** The duration new notes get from the input value. */
function inputDuration(state: EntryState, ctx: EntryContext): Duration {
  const compound = ctx.rhythm && meterOf(ctx.rhythm.timeSignature)?.kind === 'compound';
  return {
    value: state.input.value,
    dots: 0,
    ...(state.input.tuplet ? { tuplet: compound ? DUPLET : TRIPLET } : {}),
  };
}

/** Rhythms for columns up to `length`, new ones from the input value (unchanged without rhythm). */
function rhythmFor(state: EntryState, ctx: EntryContext, length: number): ColumnRhythm[] {
  if (!ctx.rhythm) return state.rhythm;
  const out = state.rhythm.slice(0, length);
  while (out.length < length) out.push({ duration: inputDuration(state, ctx) });
  return out;
}

/** Rhythm-only staff: insert a note (input value) after the selected column, or at the end. */
function insertRhythmNote(state: EntryState, ctx: EntryContext): EntryState {
  if (state.columns.length >= ctx.maxColumns) return state;
  const at = state.selected ? state.selected.column + 1 : state.columns.length;
  const columns = [...state.columns.slice(0, at), [RHYTHM_PITCH], ...state.columns.slice(at)];
  const rhythm = [
    ...state.rhythm.slice(0, at),
    { duration: inputDuration(state, ctx) },
    ...state.rhythm.slice(at),
  ];
  return commit(state, columns, at, { column: at, note: 0 }, rhythm);
}

/** Change the selected column's rhythm (or, with nothing selected, the last column's). */
function changeRhythm(
  state: EntryState,
  ctx: EntryContext,
  change: (r: ColumnRhythm) => ColumnRhythm,
): EntryState {
  if (!ctx.rhythm) return state;
  const index = state.selected?.column ?? state.columns.length - 1;
  const current = state.rhythm[index];
  if (!current || (state.columns[index] ?? []).length === 0) return state;
  const rhythm = state.rhythm.map((r, i) => (i === index ? change(r) : r));
  return commit(state, state.columns, index, state.selected ?? { column: index, note: 0 }, rhythm);
}

function withColumn(columns: Pitch[][], index: number, notes: Pitch[]): Pitch[][] {
  const out = columns.map((c) => [...c]);
  while (out.length <= index) out.push([]);
  out[index] = sortForStaff(notes);
  return out;
}

/** Add a note to a column and select it; replaces the column's note if only one is allowed. */
function addNote(state: EntryState, ctx: EntryContext, column: number, pitch: Pitch): EntryState {
  if (column >= ctx.maxColumns) return state;
  const existing = state.columns[column] ?? [];
  if (existing.some((p) => samePitch(p, pitch))) return state;
  let notes = [...existing, pitch];
  if (ctx.maxNotesPerColumn === 1) notes = [pitch];
  else if (notes.length > ctx.maxNotesPerColumn) return state;
  const columns = withColumn(state.columns, column, notes);
  const sorted = columns[column] as Pitch[];
  return commit(
    state,
    columns,
    column,
    { column, note: sorted.findIndex((p) => samePitch(p, pitch)) },
    rhythmFor(state, ctx, columns.length),
  );
}

function selectedPitch(state: EntryState): Pitch | null {
  if (!state.selected) return null;
  return state.columns[state.selected.column]?.[state.selected.note] ?? null;
}

/** Replace the selected note (keeping it selected). */
function replaceSelected(state: EntryState, pitch: Pitch): EntryState {
  const sel = state.selected;
  if (!sel) return state;
  const notes = (state.columns[sel.column] as Pitch[]).filter((_, i) => i !== sel.note);
  if (notes.some((p) => samePitch(p, pitch))) return state;
  const columns = withColumn(state.columns, sel.column, [...notes, pitch]);
  const index = (columns[sel.column] as Pitch[]).findIndex((p) => samePitch(p, pitch));
  return commit(state, columns, sel.column, { column: sel.column, note: index });
}

/** The pitch for a letter key: the nearest one to the selected/last note, else the staff's middle. */
function nearestWithLetter(state: EntryState, ctx: EntryContext, letter: Letter): Pitch {
  const anchor =
    selectedPitch(state) ??
    (state.columns[state.column] ?? []).at(-1) ??
    pitchAtPosition(0, ctx.clef);
  const anchorStep = staffStep(anchor);
  let best: Pitch | null = null;
  for (let pos = -10; pos <= 10; pos++) {
    const p = pitchAtPosition(staffPosition(anchor, ctx.clef) + pos, ctx.clef, ctx.key);
    if (p.letter !== letter) continue;
    if (!best || Math.abs(staffStep(p) - anchorStep) < Math.abs(staffStep(best) - anchorStep))
      best = p;
  }
  return best as Pitch;
}

/**
 * Edit the notes. Anything that would change a locked column, or select it to be changed, does nothing; Clear leaves
 * them.
 */
export function entryReducer(
  state: EntryState,
  action: EntryAction,
  ctx: EntryContext,
): EntryState {
  const locked = ctx.lockedColumns ?? 0;
  if (locked === 0) return reduce(state, action, ctx);
  if (action.type === 'clear') {
    if (state.columns.length <= locked) return state;
    const columns = state.columns.slice(0, locked);
    return commit(state, columns, locked - 1, null, state.rhythm.slice(0, locked));
  }
  const next = reduce(state, action, ctx);
  const changed = Array.from({ length: locked }, (_, i) => i).some(
    (i) =>
      next.rhythm[i] !== state.rhythm[i] ||
      (next.columns[i] !== state.columns[i] && !sameNotes(next.columns[i], state.columns[i])),
  );
  if (changed) return state;
  if (!next.selected || next.selected.column >= locked) return next;
  // In rhythm writing the selection is where the next note goes, so it may rest on the last locked column: deleting
  // your first note and typing another puts it back in the same place.
  if (!ctx.rhythm?.rhythmOnly) return state;
  return { ...next, column: locked - 1, selected: { column: locked - 1, note: 0 } };
}

function sameNotes(a: readonly Pitch[] = [], b: readonly Pitch[] = []): boolean {
  return a.length === b.length && a.every((p, i) => samePitch(p, b[i] as Pitch));
}

function reduce(state: EntryState, action: EntryAction, ctx: EntryContext): EntryState {
  switch (action.type) {
    case 'toggleAt': {
      if (ctx.rhythm?.rhythmOnly) {
        // Any height: the column is what counts. Click a note to select it, again to remove it.
        if (action.column >= state.columns.length)
          return insertRhythmNote({ ...state, selected: null }, ctx);
        const sel = state.selected;
        if (sel?.column === action.column) return reduce(state, { type: 'deleteSelected' }, ctx);
        return { ...state, column: action.column, selected: { column: action.column, note: 0 } };
      }
      const pitch = pitchAtPosition(action.position, action.clef ?? ctx.clef, ctx.key);
      const notes = state.columns[action.column] ?? [];
      // Clicking an existing note's line/space selects it; clicking it again removes it.
      const index = notes.findIndex((p) => staffStep(p) === staffStep(pitch));
      if (index >= 0) {
        const sel = state.selected;
        if (sel && sel.column === action.column && sel.note === index) {
          const columns = withColumn(
            state.columns,
            action.column,
            notes.filter((_, i) => i !== index),
          );
          return commit(state, columns, action.column, null);
        }
        return {
          ...state,
          column: action.column,
          selected: { column: action.column, note: index },
        };
      }
      return addNote(state, ctx, Math.min(action.column, state.columns.length), pitch);
    }
    case 'addLetter': {
      if (ctx.rhythm?.rhythmOnly) return state;
      // One note per column (a melody or scale): each letter is the next note while there's room,
      // rather than replacing the one just typed (or a given starting note).
      const full = (state.columns[state.column] ?? []).length > 0;
      const column =
        ctx.maxNotesPerColumn === 1 && full && state.columns.length < ctx.maxColumns
          ? state.columns.length
          : state.column;
      return addNote(state, ctx, column, nearestWithLetter(state, ctx, action.letter));
    }
    case 'addMidi': {
      if (action.midis.length === 0) return state;
      // A rhythm-only staff takes any played key as one more note of the input value.
      if (ctx.rhythm?.rhythmOnly) return insertRhythmNote(state, ctx);
      // MIDI entry fills a new column (or the current one if it's still empty).
      const target =
        (state.columns[state.column] ?? []).length === 0 ? state.column : state.columns.length;
      if (target >= ctx.maxColumns) return state;
      const pitches = spellNotes(action.midis, ctx.key)
        .slice(0, ctx.maxNotesPerColumn)
        .map((p) => spellAs(p, ctx.playedAs ?? []));
      const columns = withColumn(state.columns, target, pitches);
      return commit(
        state,
        columns,
        target,
        { column: target, note: (columns[target] as Pitch[]).length - 1 },
        rhythmFor(state, ctx, columns.length),
      );
    }
    case 'moveStep':
    case 'moveOctave': {
      const p = selectedPitch(state);
      if (!p) return state;
      const steps = action.type === 'moveStep' ? action.delta : action.delta * 7;
      const moved =
        action.type === 'moveOctave'
          ? { ...p, octave: p.octave + action.delta }
          : pitchAtPosition(staffPosition(p, ctx.clef) + steps, ctx.clef, ctx.key);
      const [low, high] = clefRange(ctx.clef);
      if (staffStep(moved) < staffStep(low) - 7 || staffStep(moved) > staffStep(high) + 7)
        return state;
      return replaceSelected(state, moved);
    }
    case 'accidental': {
      const p = selectedPitch(state);
      if (!p) return state;
      const accidental = p.accidental + action.change;
      if (Math.abs(accidental) > MAX_ACCIDENTAL) return state;
      return replaceSelected(state, { ...p, accidental });
    }
    case 'natural': {
      const p = selectedPitch(state);
      return p ? replaceSelected(state, { ...p, accidental: 0 }) : state;
    }
    case 'respell': {
      const p = selectedPitch(state);
      if (!p) return state;
      const options = midiToPitchCandidates(pitchToMidi(p));
      const next = options[
        (options.findIndex((o) => samePitch(o, p)) + 1) % options.length
      ] as Pitch;
      return replaceSelected(state, next);
    }
    case 'spell': {
      const p = selectedPitch(state);
      if (!p || samePitch(p, action.pitch) || pitchToMidi(p) !== pitchToMidi(action.pitch))
        return state;
      return replaceSelected(state, action.pitch);
    }
    case 'deleteSelected': {
      const sel = state.selected;
      if (ctx.rhythm?.rhythmOnly) {
        // Remove the whole column; select the one before, so the next note goes in its place.
        const index = sel?.column ?? state.columns.length - 1;
        if (index < 0 || index >= state.columns.length) return state;
        const columns = state.columns.filter((_, i) => i !== index);
        const rhythm = state.rhythm.filter((_, i) => i !== index);
        const previous = index - 1;
        return commit(
          state,
          columns,
          Math.max(0, previous),
          previous >= 0 ? { column: previous, note: 0 } : null,
          rhythm,
        );
      }
      if (!sel) return state;
      const notes = (state.columns[sel.column] as Pitch[]).filter((_, i) => i !== sel.note);
      let columns = withColumn(state.columns, sel.column, notes);
      let column = sel.column;
      // An emptied column disappears unless it's the last one (where the next note goes).
      let rhythm = state.rhythm;
      if (notes.length === 0 && sel.column < columns.length - 1) {
        columns = columns.filter((_, i) => i !== sel.column);
        rhythm = rhythm.filter((_, i) => i !== sel.column);
        column = Math.min(column, columns.length - 1);
      }
      const remaining = columns[column] ?? [];
      const selected =
        remaining.length > 0 ? { column, note: Math.min(sel.note, remaining.length - 1) } : null;
      return commit(state, columns, column, selected, rhythm);
    }
    case 'newColumn': {
      // Rhythm-only: Space adds another note of the input value.
      if (ctx.rhythm?.rhythmOnly) return insertRhythmNote(state, ctx);
      const current = state.columns[state.column] ?? [];
      if (current.length === 0 || state.columns.length >= ctx.maxColumns) return state;
      const column = state.columns.length;
      return { ...state, columns: [...state.columns, []], column, selected: null };
    }
    case 'selectColumn': {
      if (state.columns.length === 0) return state;
      const column = Math.max(0, Math.min(state.columns.length - 1, state.column + action.delta));
      const notes = state.columns[column] ?? [];
      return {
        ...state,
        column,
        selected: notes.length > 0 ? { column, note: notes.length - 1 } : null,
      };
    }
    case 'selectNote': {
      const notes = state.columns[state.column] ?? [];
      if (notes.length === 0) return state;
      const current =
        state.selected?.column === state.column ? state.selected.note : notes.length - 1;
      const note = Math.max(0, Math.min(notes.length - 1, current + action.delta));
      return { ...state, selected: { column: state.column, note } };
    }
    case 'clear':
      return state.columns.length === 0 ? state : commit(state, [], 0, null, []);
    case 'undo': {
      const previous = state.undo.at(-1);
      if (!previous) return state;
      return {
        ...state,
        ...previous,
        column: Math.max(0, previous.columns.length - 1),
        selected: null,
        undo: state.undo.slice(0, -1),
        redo: [...state.redo, { columns: state.columns, rhythm: state.rhythm }],
      };
    }
    case 'redo': {
      const next = state.redo.at(-1);
      if (!next) return state;
      return {
        ...state,
        ...next,
        column: Math.max(0, next.columns.length - 1),
        selected: null,
        undo: [...state.undo, { columns: state.columns, rhythm: state.rhythm }],
        redo: state.redo.slice(0, -1),
      };
    }
    case 'set':
      return commit(
        state,
        action.columns.map(sortForStaff),
        Math.max(0, action.columns.length - 1),
        null,
        rhythmFor({ ...state, rhythm: [] }, ctx, action.columns.length),
      );
    case 'duration': {
      if (!ctx.rhythm) return state;
      const next = { ...state, input: { ...state.input, value: action.value } };
      if (ctx.rhythm.rhythmOnly) return insertRhythmNote(next, ctx);
      if (!state.selected) return next;
      return changeRhythm(next, ctx, (r) => ({
        ...r,
        duration: { ...r.duration, value: action.value, dots: 0 },
      }));
    }
    case 'dot':
      return changeRhythm(state, ctx, (r) => ({
        ...r,
        duration: { ...r.duration, dots: ((r.duration.dots + 1) % 3) as 0 | 1 | 2 },
      }));
    case 'rest':
      // A rest can't be tied, so making one drops the tie.
      return changeRhythm(state, ctx, (r) =>
        r.rest ? { duration: r.duration } : { duration: r.duration, rest: true },
      );
    case 'tie':
      return changeRhythm(state, ctx, (r) =>
        r.rest ? r : r.tie ? { duration: r.duration } : { duration: r.duration, tie: true },
      );
    case 'tuplet':
      return ctx.rhythm
        ? { ...state, input: { ...state.input, tuplet: !state.input.tuplet } }
        : state;
  }
}

/**
 * The rhythm as written (M5b): one event per column, without trailing empty columns. Columns without a
 * rhythm (there shouldn't be any) count as quarter notes.
 */
export function entryRhythm(state: EntryState): RhythmEvent[] {
  return entryValue(state).map((_, i) => {
    const r = state.rhythm[i];
    return {
      duration: r?.duration ?? { value: 'q', dots: 0 },
      ...(r?.rest ? { rest: true } : {}),
      ...(r?.tie ? { tie: true } : {}),
    };
  });
}

/** Columns without trailing empties, for reporting the value to a parent. */
/**
 * The ways to spell the selected note (PLAN §5.3 two-step input: play or click a note, then pick its
 * spelling), lowest letter first so they read like the staff: G♯, A♭. Double sharps and flats only
 * when the note is already one (R still reaches them). Empty with nothing selected.
 */
export function spellingOptions(state: EntryState): Pitch[] {
  const p = selectedPitch(state);
  if (!p) return [];
  return midiToPitchCandidates(pitchToMidi(p))
    .filter((c) => Math.abs(c.accidental) < 2 || Math.abs(p.accidental) === 2)
    .sort((a, b) => staffStep(a) - staffStep(b));
}

export function entryValue(state: EntryState): Pitch[][] {
  const out = state.columns.map((c) => [...c]);
  while (out.length > 0 && (out.at(-1) as Pitch[]).length === 0) out.pop();
  return out;
}
