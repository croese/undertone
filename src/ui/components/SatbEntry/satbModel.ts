/**
 * Four-part (SATB) entry as a pure reducer (M7): columns of four voice slots, bass first, a selected note
 * and an undo stack. It takes StaffEntry's actions (`EntryAction`: clicks, letters, played notes, arrows,
 * accidentals, respelling), so the keys work the same, plus two of its own: select a voice, and move the
 * selected note to another voice.
 *
 * Voices are assigned by register (DECISIONS "M7 decisions"): four notes played together go bass, tenor,
 * alto, soprano from the lowest; notes entered one at a time go to the voices of their staff (below middle
 * C: bass, then tenor; from middle C up: soprano, then alto), so a column fills the way a chorale is written.
 * Moving a note to another voice swaps it with that voice's note and keeps the column as written from then
 * on (so a crossing can be written, and flagged by the checker).
 *
 * Non-chord tones (M7b, "pick and place"): a voice's note can carry one, set with `setNct` (the entry's menu
 * offers what fits, from `engine/embellishment.ts`). With `notesLocked` (the embellish drill) the chord tones
 * can't change: only NCTs are added or removed.
 */
import { identifyChord } from '../../../engine/chord';
import { type Embellishment, type NctOption, nctOptions } from '../../../engine/embellishment';
import type { KeyContext } from '../../../engine/key';
import { type Clef, pitchAtPosition, staffPosition } from '../../../engine/notation';
import {
  MAX_ACCIDENTAL,
  type Letter,
  midiToPitchCandidates,
  type Pitch,
  pitchClass,
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../../engine/pitch';
import { spellNotes } from '../../../engine/spelling';
import { type FourVoices, VOICE_NAMES, type VoiceName } from '../../../engine/voiceLeading';
import type { EntryAction } from '../StaffEntry/entryModel';

/** One column's voices, bass first: [bass, tenor, alto, soprano]; null where a voice has no note yet. */
export type Slots = readonly [Pitch | null, Pitch | null, Pitch | null, Pitch | null];

export const EMPTY: Slots = [null, null, null, null];

/** One column's non-chord tones, by voice, bass first. */
export type NctSlots = readonly [
  Embellishment | null,
  Embellishment | null,
  Embellishment | null,
  Embellishment | null,
];

export const NO_NCTS: NctSlots = [null, null, null, null];

export interface SatbSelection {
  column: number;
  /** 0 bass … 3 soprano. */
  voice: number;
}

interface Snapshot {
  columns: Slots[];
  ncts: NctSlots[];
  locked: boolean[];
  /** The column notes were going into, so undo puts the next note back where it would have gone. */
  column: number;
}

export interface SatbState {
  columns: Slots[];
  /** Each column's non-chord tones (M7b), as long as `columns`. */
  ncts: NctSlots[];
  /** Columns whose voices were assigned by hand: new notes fill the empty voices, nothing is re-sorted. */
  locked: boolean[];
  /** The column new notes go into. */
  column: number;
  selected: SatbSelection | null;
  undo: Snapshot[];
  redo: Snapshot[];
  /**
   * Notes given before the student starts (a drill's bass), kept by Clear. Their columns are laid out: a chord
   * played into one replaces what's there, whatever its bass.
   */
  given: Slots[];
}

export interface SatbContext {
  key?: KeyContext;
  maxColumns: number;
  /** The chord tones are given and can't change (the embellish drill): only NCTs can. */
  notesLocked?: boolean;
}

export type SatbAction =
  | EntryAction
  /** Select a voice's note in the current column. */
  | { type: 'selectVoice'; voice: number }
  /** Move the selected note to another voice (swapping with that voice's note). */
  | { type: 'assignVoice'; voice: number }
  | { type: 'setVoices'; columns: Slots[] }
  /** Give a voice's note a non-chord tone (null: take it away). */
  | { type: 'setNct'; column: number; voice: number; nct: Embellishment | null };

const UNDO_LIMIT = 100;
const MIDDLE_C = 60;

export function initialSatb(columns: Slots[] = [], keepGiven = false): SatbState {
  const copy = (cs: Slots[]) => cs.map((c) => [...c] as unknown as Slots);
  return {
    columns: copy(columns),
    ncts: columns.map(() => NO_NCTS),
    locked: columns.map(() => false),
    column: startColumn(columns),
    selected: null,
    undo: [],
    redo: [],
    given: keepGiven ? copy(columns) : [],
  };
}

/** The first column with room (with a given bass, the first chord), else the last. */
function startColumn(columns: readonly Slots[]): number {
  const open = columns.findIndex((c) => c.some((p) => p === null));
  return Math.max(0, open >= 0 ? open : columns.length - 1);
}

const count = (s: Slots) => s.filter((p) => p !== null).length;
const notesOf = (s: Slots) => s.filter((p): p is Pitch => p !== null);
const byPitch = (a: Pitch, b: Pitch) =>
  pitchToMidi(a) - pitchToMidi(b) || staffStep(a) - staffStep(b);

/**
 * Voices for a set of notes by register: four go bass to soprano from the lowest; fewer go to the voices of
 * their staff (below middle C: bass, then tenor, then alto; from middle C: soprano, then alto, then tenor).
 */
export function assignByRegister(notes: readonly Pitch[]): Slots {
  const sorted = [...notes].sort(byPitch).slice(0, 4);
  if (sorted.length === 4) return sorted as unknown as Slots;
  const slots: (Pitch | null)[] = [null, null, null, null];
  const place = (p: Pitch, order: number[]) => {
    const free = order.find((v) => slots[v] === null);
    if (free !== undefined) slots[free] = p;
  };
  const low = sorted.filter((p) => pitchToMidi(p) < MIDDLE_C);
  const high = sorted.filter((p) => pitchToMidi(p) >= MIDDLE_C).reverse();
  for (const p of low) place(p, [0, 1, 2, 3]);
  for (const p of high) place(p, [3, 2, 1, 0]);
  // Keep the voices in order where the staffs overflowed (three notes below middle C, say).
  const filled = slots.flatMap((p, v) => (p ? [v] : []));
  const inOrder = filled.map((v) => slots[v] as Pitch).sort(byPitch);
  filled.forEach((v, i) => (slots[v] = inOrder[i] ?? null));
  return slots as unknown as Slots;
}

/** The empty voice that fits a new note best in a hand-assigned column: the one its pitch sits between. */
function freeVoiceFor(slots: Slots, p: Pitch): number {
  const m = pitchToMidi(p);
  let best = -1;
  let bestCost = Infinity;
  slots.forEach((q, v) => {
    if (q !== null) return;
    let cost = 0;
    slots.forEach((r, w) => {
      if (!r) return;
      if (w < v && pitchToMidi(r) > m) cost++;
      if (w > v && pitchToMidi(r) < m) cost++;
    });
    if (cost < bestCost) [best, bestCost] = [v, cost];
  });
  return best;
}

function commit(
  state: SatbState,
  columns: Slots[],
  locked: boolean[],
  column: number,
  selected: SatbSelection | null,
  ncts: NctSlots[] = fitNcts(state.ncts, state.columns, columns),
): SatbState {
  return {
    ...state,
    columns,
    ncts,
    locked,
    column,
    selected,
    undo: [...state.undo, snapshot(state)].slice(-UNDO_LIMIT),
    redo: [],
  };
}

/**
 * NCTs kept beside the notes: one row per column. An NCT follows its chord tone, so it's kept only while its
 * voice holds the same note (spelling included): moving, respelling or replacing the note, or a re-sort by
 * register that hands the voice another note, takes it away (review of M7b).
 */
function fitNcts(
  ncts: readonly NctSlots[],
  before: readonly Slots[],
  columns: readonly Slots[],
): NctSlots[] {
  return columns.map(
    (c, i) =>
      (ncts[i] ?? NO_NCTS).map((e, v) => {
        const now = c[v];
        const was = before[i]?.[v];
        return now && was && samePitch(now, was) ? e : null;
      }) as unknown as NctSlots,
  );
}

const snapshot = (state: SatbState): Snapshot => ({
  columns: state.columns,
  ncts: state.ncts,
  locked: state.locked,
  column: state.column,
});

function withSlots(state: SatbState, index: number, slots: Slots, lock?: boolean) {
  const columns = [...state.columns];
  const locked = [...state.locked];
  while (columns.length <= index) {
    columns.push(EMPTY);
    locked.push(false);
  }
  columns[index] = slots;
  if (lock !== undefined) locked[index] = lock;
  return { columns, locked };
}

/** Add a note to a column (if it has room) and select it. */
function addNote(state: SatbState, ctx: SatbContext, column: number, pitch: Pitch): SatbState {
  if (column >= ctx.maxColumns) return state;
  const slots = state.columns[column] ?? EMPTY;
  if (count(slots) >= 4) return state;
  let next: Slots;
  if (state.locked[column]) {
    const v = freeVoiceFor(slots, pitch);
    next = slots.map((p, w) => (w === v ? pitch : p)) as unknown as Slots;
  } else {
    next = assignByRegister([...notesOf(slots), pitch]);
  }
  const { columns, locked } = withSlots(state, column, next);
  const voice = next.findIndex((p) => p === pitch);
  return commit(state, columns, locked, column, { column, voice });
}

function selectedPitch(state: SatbState): Pitch | null {
  const sel = state.selected;
  return sel ? (state.columns[sel.column]?.[sel.voice] ?? null) : null;
}

/** Change the selected note's pitch; it keeps its voice. */
function replaceSelected(state: SatbState, pitch: Pitch): SatbState {
  const sel = state.selected;
  if (!sel) return state;
  const slots = state.columns[sel.column] ?? EMPTY;
  const next = slots.map((p, v) => (v === sel.voice ? pitch : p)) as unknown as Slots;
  const { columns, locked } = withSlots(state, sel.column, next);
  return commit(state, columns, locked, sel.column, sel);
}

/** The pitch for a letter key: nearest to the selected or last note, else around the treble staff. */
function nearestWithLetter(state: SatbState, ctx: SatbContext, letter: Letter): Pitch {
  const slots = state.columns[state.column] ?? EMPTY;
  const anchor = selectedPitch(state) ?? notesOf(slots).at(-1) ?? pitchAtPosition(0, 'treble');
  const clef: Clef = pitchToMidi(anchor) < MIDDLE_C ? 'bass' : 'treble';
  let best: Pitch | null = null;
  for (let pos = -10; pos <= 10; pos++) {
    const p = pitchAtPosition(staffPosition(anchor, clef) + pos, clef, ctx.key);
    if (p.letter !== letter) continue;
    const d = (q: Pitch) => Math.abs(staffStep(q) - staffStep(anchor));
    if (!best || d(p) < d(best)) best = p;
  }
  return best as Pitch;
}

/** Where the next note goes: the current column while it has room, else the next one with room, else a new one. */
function targetColumn(state: SatbState): number {
  for (let i = state.column; i < state.columns.length; i++) {
    if (count(state.columns[i] ?? EMPTY) < 4) return i;
  }
  return state.columns.length;
}

/** What a locked staff (the embellish drill) still lets you do: select notes, and set their NCTs. */
const LOCKED_ALLOWED = new Set<SatbAction['type']>([
  'selectColumn',
  'selectNote',
  'selectVoice',
  'setNct',
  'undo',
  'redo',
  'clear',
]);

export function satbReducer(state: SatbState, action: SatbAction, ctx: SatbContext): SatbState {
  if (ctx.notesLocked && !LOCKED_ALLOWED.has(action.type)) {
    // Clicking a note selects it; Backspace takes its NCT away.
    if (action.type === 'toggleAt') {
      const pitch = pitchAtPosition(action.position, action.clef ?? 'treble', ctx.key);
      const slots = state.columns[action.column] ?? EMPTY;
      const voice = slots.findIndex((p) => p !== null && staffStep(p) === staffStep(pitch));
      return voice >= 0
        ? { ...state, column: action.column, selected: { column: action.column, voice } }
        : state;
    }
    const sel = state.selected;
    if (action.type === 'deleteSelected' && sel)
      return satbReducer(state, { type: 'setNct', ...sel, nct: null }, ctx);
    return state;
  }
  switch (action.type) {
    case 'toggleAt': {
      const pitch = pitchAtPosition(action.position, action.clef ?? 'treble', ctx.key);
      const slots = state.columns[action.column] ?? EMPTY;
      // Clicking a note's line or space selects it; clicking it again removes it.
      const voice = slots.findIndex((p) => p !== null && staffStep(p) === staffStep(pitch));
      if (voice >= 0) {
        const sel = state.selected;
        if (sel?.column === action.column && sel.voice === voice)
          return satbReducer(state, { type: 'deleteSelected' }, ctx);
        return { ...state, column: action.column, selected: { column: action.column, voice } };
      }
      return addNote(state, ctx, Math.min(action.column, state.columns.length), pitch);
    }
    case 'addLetter':
      return addNote(state, ctx, targetColumn(state), nearestWithLetter(state, ctx, action.letter));
    case 'addMidi': {
      if (action.midis.length === 0) return state;
      const pitches = spellNotes(action.midis, ctx.key).slice(0, 4);
      // One key at a time fills the current column; a chord played together is a column of its own.
      if (pitches.length === 1) {
        const p = pitches[0] as Pitch;
        return addNote(state, ctx, targetColumn(state), p);
      }
      // A chord played together fills the column where notes go. A column you're entering is replaced only when
      // the chord holds its notes: each at the same pitch, or an octave away in the same voice (the whole chord
      // played again, its bass an octave up). Matching by note name alone let E4 C5 G5 wipe out a C3 and G3
      // entered one at a time (review of M7b).
      const target = targetColumn(state);
      const slots = state.columns[target] ?? EMPTY;
      const there = notesOf(slots);
      const playedMidis = pitches.map(pitchToMidi);
      const fits =
        there.length + pitches.length <= 4 &&
        !there.some((p) => playedMidis.includes(pitchToMidi(p)));
      const roles = assignByRegister(pitches);
      const holds =
        there.length > 0 &&
        slots.every((p, v) => {
          if (!p) return true;
          const role = roles[v];
          return (
            playedMidis.includes(pitchToMidi(p)) ||
            (role !== null && role !== undefined && pitchClass(role) === pitchClass(p))
          );
        });
      // Added when it fits; else it replaces a column that holds its notes or was laid out in advance (a drill's
      // given bass, a lesson's preset columns: any before the last); else it starts a new column.
      const laidOut = target < state.given.length || target < state.columns.length - 1;
      const replaces = !fits && (holds || laidOut);
      const column = replaces || fits ? target : state.columns.length;
      if (column >= ctx.maxColumns) return state;
      const notes = column === target && !replaces ? [...there, ...pitches] : pitches;
      const { columns, locked } = withSlots(state, column, assignByRegister(notes), false);
      return commit(state, columns, locked, column, null);
    }
    case 'moveStep':
    case 'moveOctave': {
      const p = selectedPitch(state);
      if (!p) return state;
      const clef: Clef = pitchToMidi(p) < MIDDLE_C ? 'bass' : 'treble';
      const moved =
        action.type === 'moveOctave'
          ? { ...p, octave: p.octave + action.delta }
          : pitchAtPosition(staffPosition(p, clef) + action.delta, clef, ctx.key);
      if (pitchToMidi(moved) < 28 || pitchToMidi(moved) > 96) return state;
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
      const next = options[(options.findIndex((o) => samePitch(o, p)) + 1) % options.length];
      return next ? replaceSelected(state, next) : state;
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
      const slots = state.columns[sel.column] ?? EMPTY;
      const next = slots.map((p, v) => (v === sel.voice ? null : p)) as unknown as Slots;
      let { columns, locked } = withSlots(state, sel.column, next);
      let ncts = fitNcts(state.ncts, state.columns, columns);
      let column = sel.column;
      // An emptied column disappears unless it's the last one (where the next note goes).
      if (count(next) === 0 && sel.column < columns.length - 1) {
        columns = columns.filter((_, i) => i !== sel.column);
        locked = locked.filter((_, i) => i !== sel.column);
        ncts = ncts.filter((_, i) => i !== sel.column);
        column = Math.min(column, columns.length - 1);
      }
      const remaining = columns[column] ?? EMPTY;
      const voice = [3, 2, 1, 0].find((v) => remaining[v] !== null);
      return commit(
        state,
        columns,
        locked,
        column,
        voice === undefined ? null : { column, voice },
        ncts,
      );
    }
    case 'newColumn': {
      const current = state.columns[state.column];
      if (!current || count(current) === 0 || state.columns.length >= ctx.maxColumns) return state;
      const column = state.columns.length;
      return {
        ...state,
        columns: [...state.columns, EMPTY],
        ncts: [...state.ncts, NO_NCTS],
        locked: [...state.locked, false],
        column,
        selected: null,
      };
    }
    case 'selectColumn': {
      if (state.columns.length === 0) return state;
      const column = Math.max(0, Math.min(state.columns.length - 1, state.column + action.delta));
      const slots = state.columns[column] ?? EMPTY;
      const voice = state.selected?.voice ?? 3;
      const pick = slots[voice] ? voice : [3, 2, 1, 0].find((v) => slots[v] !== null);
      return { ...state, column, selected: pick === undefined ? null : { column, voice: pick } };
    }
    case 'selectNote': {
      // Up and down through the voices that have notes (Alt+↑/↓).
      const slots = state.columns[state.column] ?? EMPTY;
      const filled = [0, 1, 2, 3].filter((v) => slots[v] !== null);
      if (filled.length === 0) return state;
      const at = filled.indexOf(state.selected?.voice ?? 3);
      const next =
        filled[
          Math.max(0, Math.min(filled.length - 1, (at < 0 ? filled.length - 1 : at) + action.delta))
        ];
      return next === undefined
        ? state
        : { ...state, selected: { column: state.column, voice: next } };
    }
    case 'selectVoice': {
      const slots = state.columns[state.column] ?? EMPTY;
      return slots[action.voice]
        ? { ...state, selected: { column: state.column, voice: action.voice } }
        : state;
    }
    case 'assignVoice': {
      const sel = state.selected;
      if (!sel || sel.voice === action.voice) return state;
      const slots = state.columns[sel.column] ?? EMPTY;
      const next = [...slots];
      [next[sel.voice], next[action.voice]] = [
        slots[action.voice] ?? null,
        slots[sel.voice] ?? null,
      ];
      const { columns, locked } = withSlots(state, sel.column, next as unknown as Slots, true);
      // The NCTs move with their notes.
      const ncts = state.ncts.map((r, i) => {
        if (i !== sel.column) return r;
        const row = [...r];
        [row[sel.voice], row[action.voice]] = [r[action.voice] ?? null, r[sel.voice] ?? null];
        return row as unknown as NctSlots;
      });
      return commit(
        state,
        columns,
        locked,
        sel.column,
        { column: sel.column, voice: action.voice },
        fitNcts(ncts, columns, columns),
      );
    }
    case 'clear': {
      // Back to the given notes (a drill's bass), or to nothing.
      const given = state.given.map((c) => [...c] as unknown as Slots);
      const same =
        given.length === state.columns.length &&
        given.every((c, i) => c.every((p, v) => p === (state.columns[i]?.[v] ?? null))) &&
        state.ncts.every((r) => r.every((e) => !e));
      if (same || (given.length === 0 && state.columns.length === 0)) return state;
      return commit(
        state,
        given,
        given.map(() => false),
        startColumn(given),
        null,
        given.map(() => NO_NCTS),
      );
    }
    case 'undo': {
      const previous = state.undo.at(-1);
      if (!previous) return state;
      return {
        ...state,
        ...previous,
        selected: null,
        undo: state.undo.slice(0, -1),
        redo: [...state.redo, snapshot(state)],
      };
    }
    case 'redo': {
      const next = state.redo.at(-1);
      if (!next) return state;
      return {
        ...state,
        ...next,
        selected: null,
        undo: [...state.undo, snapshot(state)],
        redo: state.redo.slice(0, -1),
      };
    }
    case 'set':
      return commit(
        state,
        action.columns.map(assignByRegister),
        action.columns.map(() => false),
        Math.max(0, action.columns.length - 1),
        null,
        action.columns.map(() => NO_NCTS),
      );
    case 'setVoices':
      return commit(
        state,
        action.columns,
        action.columns.map(() => true),
        Math.max(0, action.columns.length - 1),
        null,
        action.columns.map(() => NO_NCTS),
      );
    case 'setNct': {
      const { column, voice, nct } = action;
      if (!state.columns[column]?.[voice]) return state;
      const row = state.ncts[column] ?? NO_NCTS;
      if (row[voice] === nct || (!row[voice] && !nct)) return state;
      const ncts = state.ncts.map((r, i) =>
        i === column ? (r.map((e, v) => (v === voice ? nct : e)) as unknown as NctSlots) : r,
      );
      return commit(state, state.columns, state.locked, column, { column, voice }, ncts);
    }
    // Rhythm actions don't apply to four-part entry.
    case 'duration':
    case 'dot':
    case 'rest':
    case 'tie':
    case 'tuplet':
      return state;
  }
}

/** The columns written so far, without trailing empty ones. */
export function satbValue(state: SatbState): Slots[] {
  const out = [...state.columns];
  while (out.length > 0 && count(out.at(-1) as Slots) === 0) out.pop();
  return out;
}

/** The non-chord tones of the columns `satbValue` gives. */
export function satbNcts(state: SatbState): NctSlots[] {
  return state.ncts.slice(0, satbValue(state).length);
}

/** The columns as four voices each, or null while any voice of any column is missing. */
export function completeVoices(columns: readonly Slots[]): FourVoices[] | null {
  if (columns.length === 0 || columns.some((c) => count(c) < 4)) return null;
  return columns as unknown as FourVoices[];
}

/** A voice's name, for labels and descriptions. */
export const voiceName = (v: number): VoiceName => VOICE_NAMES[v] as VoiceName;

/** Spellings of the selected note (the two-step spelling buttons), lowest letter first. */
export function satbSpellings(state: SatbState): Pitch[] {
  const p = selectedPitch(state);
  if (!p) return [];
  return midiToPitchCandidates(pitchToMidi(p))
    .filter((c) => Math.abs(c.accidental) < 2 || Math.abs(p.accidental) === 2)
    .sort((a, b) => staffStep(a) - staffStep(b));
}

/**
 * The non-chord tones the selected note can take (M7b): the menu's choices. A suspension needs the chord before
 * to end on its chord tone, and a note after the beat needs the next chord to start on one.
 */
export function nctMenu(state: SatbState, key: KeyContext | undefined): NctOption[] {
  const sel = state.selected;
  if (!sel || !key) return [];
  const { column, voice } = sel;
  const here = state.columns[column]?.[voice];
  if (!here) return [];
  const notes = notesOf(state.columns[column] ?? EMPTY);
  const chord = notes.length >= 3 ? identifyChord(notes, key)[0] : undefined;
  const prev = state.columns[column - 1]?.[voice] ?? null;
  const next = state.columns[column + 1]?.[voice] ?? null;
  const prevNct = state.ncts[column - 1]?.[voice];
  const nextNct = state.ncts[column + 1]?.[voice];
  return nctOptions(
    {
      here,
      chordTones: chord ? chord.tones : notes,
      ...(prev && !(prevNct && !prevNct.onBeat) ? { before: prev } : {}),
      ...(next && !nextNct?.onBeat ? { after: next } : {}),
    },
    key,
  );
}
