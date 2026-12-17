/**
 * Counterpoint entry as a pure reducer (M7c): one pitch per slot of the species' fixed rhythm (DECISIONS
 * "M7c decisions"), so there are no durations to enter, only notes. It takes StaffEntry's actions (clicks,
 * letters, played keys, arrows, accidentals, respelling), so the keys work as on every other staff.
 *
 * A letter or a played key writes the next note: into the selected slot while it's empty, else into the one
 * after it, which becomes the selected slot. So typing D F E … fills the line left to right, and a note
 * already there is changed by selecting it (a click, ←/→) and moving it (↑/↓, accidentals) or clicking
 * another line or space. Backspace empties the selected slot.
 */
import { spellInMode, type CpExercise } from '../../../engine/counterpoint';
import type { KeyContext } from '../../../engine/key';
import { type Clef, pitchAtPosition, staffPosition } from '../../../engine/notation';
import {
  type Letter,
  MAX_ACCIDENTAL,
  midiToPitchCandidates,
  type Pitch,
  pitchToMidi,
  samePitch,
  staffStep,
} from '../../../engine/pitch';
import type { EntryAction } from '../StaffEntry/entryModel';

export type CpSlots = readonly (Pitch | null)[];

export interface CpEntryState {
  notes: CpSlots;
  selected: number;
  undo: CpSlots[];
  redo: CpSlots[];
}

export interface CpEntryContext {
  exercise: CpExercise;
  /** The key signature (the mode's parent major, `modeKey`). */
  key: KeyContext;
  /** The counterpoint's staff. */
  clef: Clef;
}

export type CpEntryAction =
  | EntryAction
  /** Select a slot (a click on a note, or on where one goes). */
  | { type: 'select'; slot: number };

/** Notes outside this range (an organ's pedal E1 to C7) aren't written. */
const LOWEST = 28;
const HIGHEST = 96;

export function initialCpEntry(count: number, notes: CpSlots = []): CpEntryState {
  return {
    notes: Array.from({ length: count }, (_, i) => notes[i] ?? null),
    selected: 0,
    undo: [],
    redo: [],
  };
}

function commit(state: CpEntryState, notes: CpSlots, selected: number): CpEntryState {
  return { notes, selected, undo: [...state.undo, state.notes].slice(-100), redo: [] };
}

function withNote(state: CpEntryState, slot: number, pitch: Pitch | null): CpEntryState {
  if (slot < 0 || slot >= state.notes.length) return state;
  const here = state.notes[slot] ?? null;
  if (pitch && (pitchToMidi(pitch) < LOWEST || pitchToMidi(pitch) > HIGHEST)) return state;
  if (here === pitch || (here && pitch && samePitch(here, pitch))) {
    return state.selected === slot ? state : { ...state, selected: slot };
  }
  return commit(
    state,
    state.notes.map((p, i) => (i === slot ? pitch : p)),
    slot,
  );
}

/** Where the next written note goes: the selected slot while it's empty, else the one after it. */
export function nextSlot(state: CpEntryState): number {
  const here = state.notes[state.selected];
  return here ? Math.min(state.notes.length - 1, state.selected + 1) : state.selected;
}

/** The note a letter means: the one with that letter nearest the note before (or the c.f.'s first note). */
function nearestWithLetter(
  state: CpEntryState,
  ctx: CpEntryContext,
  slot: number,
  letter: Letter,
): Pitch {
  const anchor =
    state.notes
      .slice(0, slot)
      .reverse()
      .find((p): p is Pitch => p !== null) ??
    state.notes[slot] ??
    defaultAnchor(ctx);
  let best: Pitch | null = null;
  for (let pos = -6; pos <= 6; pos++) {
    const p = pitchAtPosition(staffPosition(anchor, ctx.clef) + pos, ctx.clef, ctx.key);
    if (p.letter !== letter) continue;
    if (!best || Math.abs(pos) < Math.abs(staffStep(best) - staffStep(anchor))) best = p;
  }
  return best ?? anchor;
}

/** Where a first note is looked for: the c.f.'s first note, an octave up or down on the counterpoint's side. */
function defaultAnchor(ctx: CpEntryContext): Pitch {
  const first = ctx.exercise.cf[0] ?? pitchAtPosition(0, ctx.clef, ctx.key);
  return { ...first, octave: first.octave + (ctx.exercise.cfAbove ? -1 : 1) };
}

export function cpEntryReducer(
  state: CpEntryState,
  action: CpEntryAction,
  ctx: CpEntryContext,
): CpEntryState {
  const selectedPitch = state.notes[state.selected] ?? null;
  switch (action.type) {
    case 'select':
      return action.slot >= 0 && action.slot < state.notes.length
        ? { ...state, selected: action.slot }
        : state;
    case 'toggleAt': {
      // A click: on the selected note's line or space, it's taken away; elsewhere the slot gets that note.
      const slot = Math.max(0, Math.min(state.notes.length - 1, action.column));
      const pitch = pitchAtPosition(action.position, action.clef ?? ctx.clef, ctx.key);
      const here = state.notes[slot];
      if (here && staffStep(here) === staffStep(pitch)) {
        return state.selected === slot ? withNote(state, slot, null) : { ...state, selected: slot };
      }
      return withNote(state, slot, pitch);
    }
    case 'addLetter': {
      const slot = nextSlot(state);
      return withNote(state, slot, nearestWithLetter(state, ctx, slot, action.letter));
    }
    case 'addMidi': {
      // A chord means nothing in one part: its top note is written (the lowest, below the c.f.).
      const midi = ctx.exercise.cfAbove ? Math.min(...action.midis) : Math.max(...action.midis);
      if (!Number.isFinite(midi)) return state;
      return withNote(state, nextSlot(state), spellInMode(ctx.exercise.mode, midi));
    }
    case 'moveStep':
    case 'moveOctave': {
      if (!selectedPitch) return state;
      const moved =
        action.type === 'moveOctave'
          ? { ...selectedPitch, octave: selectedPitch.octave + action.delta }
          : pitchAtPosition(
              staffPosition(selectedPitch, ctx.clef) + action.delta,
              ctx.clef,
              ctx.key,
            );
      return withNote(state, state.selected, moved);
    }
    case 'accidental': {
      if (!selectedPitch) return state;
      const accidental = selectedPitch.accidental + action.change;
      if (Math.abs(accidental) > MAX_ACCIDENTAL) return state;
      return withNote(state, state.selected, { ...selectedPitch, accidental });
    }
    case 'natural':
      return selectedPitch
        ? withNote(state, state.selected, { ...selectedPitch, accidental: 0 })
        : state;
    case 'respell': {
      if (!selectedPitch) return state;
      const options = midiToPitchCandidates(pitchToMidi(selectedPitch));
      const next =
        options[(options.findIndex((o) => samePitch(o, selectedPitch)) + 1) % options.length];
      return next ? withNote(state, state.selected, next) : state;
    }
    case 'spell':
      return selectedPitch && pitchToMidi(selectedPitch) === pitchToMidi(action.pitch)
        ? withNote(state, state.selected, action.pitch)
        : state;
    case 'deleteSelected':
      return withNote(state, state.selected, null);
    case 'newColumn':
    case 'selectColumn': {
      const delta = action.type === 'newColumn' ? 1 : action.delta;
      const selected = Math.max(0, Math.min(state.notes.length - 1, state.selected + delta));
      return { ...state, selected };
    }
    case 'clear':
      return state.notes.every((p) => p === null)
        ? state
        : commit(
            state,
            state.notes.map(() => null),
            0,
          );
    case 'set':
      return commit(
        state,
        state.notes.map((_, i) => action.columns[i]?.[0] ?? null),
        state.selected,
      );
    case 'undo': {
      const previous = state.undo.at(-1);
      if (!previous) return state;
      return {
        notes: previous,
        selected: Math.min(state.selected, previous.length - 1),
        undo: state.undo.slice(0, -1),
        redo: [...state.redo, state.notes],
      };
    }
    case 'redo': {
      const next = state.redo.at(-1);
      if (!next) return state;
      return {
        notes: next,
        selected: state.selected,
        undo: [...state.undo, state.notes],
        redo: state.redo.slice(0, -1),
      };
    }
    default:
      // Rhythm keys and Alt+↑/↓ (another note of a chord) mean nothing here.
      return state;
  }
}
