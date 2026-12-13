/**
 * StaffEntry's editing state as a pure reducer: columns of notes (a note or chord each), a selected
 * note, and an undo stack. All the click/key/MIDI handlers in StaffEntry.tsx turn into these actions,
 * so the editing rules are tested without a DOM.
 *
 * Spelling rules come from the engine: clicks use the key signature (`pitchAtPosition`), MIDI uses
 * PLAN §5 context spelling (`spellNotes`), and "respell" cycles through `midiToPitchCandidates`.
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
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';

export interface Selection {
  column: number;
  /** Index into that column's notes (kept sorted lowest first). */
  note: number;
}

export interface EntryState {
  columns: Pitch[][];
  /** The column new notes go into. Always valid when columns exist (0 when empty). */
  column: number;
  selected: Selection | null;
  undo: Pitch[][][];
  redo: Pitch[][][];
}

export interface EntryContext {
  /** The clef letter keys and arrows work in (the treble for a grand staff). */
  clef: Clef;
  key?: KeyContext;
  /** Most notes allowed in one column (e.g. 1 for single-note answers). */
  maxNotesPerColumn: number;
  /** Most columns allowed. */
  maxColumns: number;
}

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
  | { type: 'set'; columns: Pitch[][] };

export function initialEntry(columns: Pitch[][] = []): EntryState {
  return { columns, column: Math.max(0, columns.length - 1), selected: null, undo: [], redo: [] };
}

const UNDO_LIMIT = 100;

/** Apply a change to the columns, recording undo and keeping columns sorted. */
function commit(
  state: EntryState,
  columns: Pitch[][],
  column: number,
  selected: Selection | null,
): EntryState {
  return {
    columns,
    column,
    selected,
    undo: [...state.undo, state.columns].slice(-UNDO_LIMIT),
    redo: [],
  };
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
  return commit(state, columns, column, {
    column,
    note: sorted.findIndex((p) => samePitch(p, pitch)),
  });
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

export function entryReducer(
  state: EntryState,
  action: EntryAction,
  ctx: EntryContext,
): EntryState {
  switch (action.type) {
    case 'toggleAt': {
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
      // MIDI entry fills a new column (or the current one if it's still empty).
      const target =
        (state.columns[state.column] ?? []).length === 0 ? state.column : state.columns.length;
      if (target >= ctx.maxColumns) return state;
      const pitches = spellNotes(action.midis, ctx.key).slice(0, ctx.maxNotesPerColumn);
      const columns = withColumn(state.columns, target, pitches);
      return commit(state, columns, target, {
        column: target,
        note: (columns[target] as Pitch[]).length - 1,
      });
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
      if (!sel) return state;
      const notes = (state.columns[sel.column] as Pitch[]).filter((_, i) => i !== sel.note);
      let columns = withColumn(state.columns, sel.column, notes);
      let column = sel.column;
      // An emptied column disappears unless it's the last one (where the next note goes).
      if (notes.length === 0 && sel.column < columns.length - 1) {
        columns = columns.filter((_, i) => i !== sel.column);
        column = Math.min(column, columns.length - 1);
      }
      const remaining = columns[column] ?? [];
      const selected =
        remaining.length > 0 ? { column, note: Math.min(sel.note, remaining.length - 1) } : null;
      return commit(state, columns, column, selected);
    }
    case 'newColumn': {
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
      return state.columns.length === 0 ? state : commit(state, [], 0, null);
    case 'undo': {
      const previous = state.undo.at(-1);
      if (!previous) return state;
      return {
        columns: previous,
        column: Math.max(0, previous.length - 1),
        selected: null,
        undo: state.undo.slice(0, -1),
        redo: [...state.redo, state.columns],
      };
    }
    case 'redo': {
      const next = state.redo.at(-1);
      if (!next) return state;
      return {
        columns: next,
        column: Math.max(0, next.length - 1),
        selected: null,
        undo: [...state.undo, state.columns],
        redo: state.redo.slice(0, -1),
      };
    }
    case 'set':
      return commit(
        state,
        action.columns.map(sortForStaff),
        Math.max(0, action.columns.length - 1),
        null,
      );
  }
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
