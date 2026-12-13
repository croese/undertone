/**
 * StaffEntry: write notes on a staff (PLAN §9 M1), reused by every "write" drill from M2 on.
 *
 * Ways in, all turned into `entryModel` actions:
 * - **Click/tap** a line or space (in the column under the pointer, or right of the last note for a new one).
 * - **Keys** while focused: letters A–G add a note, ↑/↓ move it (Shift: octave), ←/→ change column,
 *   Alt+↑/↓ select another note in a chord, # or = sharpen, - flatten, N natural, R respell,
 *   Space new column, Backspace delete, Cmd/Ctrl+Z undo (Shift: redo).
 * - **Playing** (MIDI keyboard or the on-screen piano): each captured note or chord is added, spelled by
 *   the engine's context rules (PLAN §5); then respell if needed.
 * - **Spelling buttons** (PLAN §5.3 two-step input): with a note selected, a row of its spellings
 *   (e.g. G♯ | A♭) appears under the staff; pick one. R cycles through the same list.
 *
 * While it has focus, the computer-keyboard piano pauses so letters type note names (DECISIONS.md, M1).
 * The `data-note-entry` attribute is how the QWERTY adapter knows.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { KeyContext } from '../../../engine/key';
import type { Clef } from '../../../engine/notation';
import { formatPitch, formatPitchName, type Pitch, samePitch } from '../../../engine/pitch';
import { useServices } from '../../../app/useServices';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import type { StaffColumn, StaffLayout } from '../Staff/types';
import { hitTest, keyToAction } from './entryInput';
import {
  type EntryAction,
  type EntryContext,
  entryReducer,
  entryValue,
  initialEntry,
  spellingOptions,
} from './entryModel';
import styles from './StaffEntry.module.css';

export interface StaffEntryProps {
  clef: Clef | 'grand';
  keySignature?: KeyContext;
  /** Accessible name, e.g. "Your answer". */
  label: string;
  maxNotesPerColumn?: number;
  maxColumns?: number;
  initial?: Pitch[][];
  onChange?: (columns: Pitch[][]) => void;
}

/** The entry that was focused last receives played notes while focus is in the piano dock. */
let lastFocusedEntry: string | null = null;

export function StaffEntry({
  clef,
  keySignature,
  label,
  maxNotesPerColumn = 8,
  maxColumns = 8,
  initial,
  onChange,
}: StaffEntryProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const { midi } = useServices();
  const root = useRef<HTMLDivElement>(null);
  const layout = useRef<StaffLayout | null>(null);
  const [focused, setFocused] = useState(false);

  const ctx: EntryContext = useMemo(
    () => ({
      clef: clef === 'grand' ? 'treble' : clef,
      key: keySignature,
      maxNotesPerColumn,
      maxColumns,
    }),
    [clef, keySignature, maxNotesPerColumn, maxColumns],
  );
  const [state, dispatchRaw] = useReducer(
    (s: ReturnType<typeof initialEntry>, a: EntryAction) => entryReducer(s, a, ctx),
    initial,
    initialEntry,
  );
  const dispatch = useCallback((a: EntryAction) => {
    dispatchRaw(a);
  }, []);

  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });
  const value = useMemo(() => entryValue(state), [state]);
  const firstRender = useRef(true);
  // A layout effect, so the value is reported during the same commit: an Enter pressed right after
  // the last key must check what's on the staff, not the value before it.
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    onChangeRef.current?.(value);
  }, [value]);

  // Played notes: accept them while focused, or while focus is in the piano dock and we were last.
  useEffect(
    () =>
      midi.subscribe((event) => {
        if (event.type !== 'chord') return;
        const active = document.activeElement;
        const inside = !!root.current && !!active && root.current.contains(active);
        const inDock = !!active?.closest('[data-keyboard-dock]');
        if (inside || (inDock && lastFocusedEntry === id))
          dispatch({ type: 'addMidi', midis: event.midis });
      }),
    [midi, id, dispatch],
  );

  const columns: StaffColumn[] = useMemo(() => {
    const out: StaffColumn[] = state.columns.map((notes, c) => ({
      notes: notes.map((pitch, n) => ({
        pitch,
        mark:
          focused && state.selected?.column === c && state.selected.note === n
            ? 'selected'
            : undefined,
      })),
    }));
    // A free slot after the last note, so there's somewhere to click for the next one.
    const last = state.columns.at(-1);
    if ((!last || last.length > 0) && out.length < maxColumns) out.push({ notes: [] });
    return out;
  }, [state, focused, maxColumns]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only clicks on the staff drawing; the buttons below handle their own. VexFlow's <svg> has
    // pointer-events: none, so the click lands on the staff's <figure>; measure from the svg inside it.
    const svg = (e.target as Element).closest('figure')?.querySelector('svg');
    if (!svg || !layout.current) return;
    const rect = svg.getBoundingClientRect();
    const hit = hitTest(
      layout.current,
      e.clientX - rect.left,
      e.clientY - rect.top,
      state.columns.length,
    );
    if (!hit) return;
    const stave = layout.current.staves[hit.clefIndex];
    dispatch({ type: 'toggleAt', column: hit.column, position: hit.position, clef: stave?.clef });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const action = keyToAction(e);
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    dispatch(action);
  };

  const spellings = spellingOptions(state);
  const selected = state.selected
    ? state.columns[state.selected.column]?.[state.selected.note]
    : undefined;

  const status = state.selected
    ? 'A note is selected: ↑/↓ moves it, #/- changes its accidental, R respells, Backspace deletes.'
    : 'Click the staff, type A–G, or play notes.';

  return (
    <div
      ref={root}
      className={styles.entry}
      data-note-entry=""
      data-focused={focused ? '' : undefined}
      tabIndex={0}
      role="group"
      aria-label={label}
      aria-describedby={helpId}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onFocus={() => {
        setFocused(true);
        lastFocusedEntry = id;
      }}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <Staff
        clef={clef}
        keySignature={keySignature}
        columns={columns}
        label={label}
        onLayout={(l) => {
          layout.current = l;
        }}
      />
      <p id={helpId} className={styles.help}>
        {focused ? status : 'Click here or press Tab to write on the staff.'}{' '}
        <span className={styles.keys}>
          <kbd>A</kbd>–<kbd>G</kbd> note · <kbd>↑</kbd>/<kbd>↓</kbd> step (<kbd>Shift</kbd> octave)
          · <kbd>#</kbd> <kbd>-</kbd> <kbd>N</kbd> accidentals · <kbd>R</kbd> respell ·{' '}
          <kbd>Space</kbd> next · <kbd>⌫</kbd> delete · <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd> undo
        </span>
      </p>
      {spellings.length > 1 && selected && (
        <div
          className={styles.spellings}
          role="group"
          aria-label={`Spell ${formatPitch(selected)} as`}
        >
          {spellings.map((p) => (
            <Button
              key={formatPitch(p)}
              pressed={samePitch(p, selected)}
              aria-label={formatPitch(p)}
              onClick={() => {
                dispatch({ type: 'spell', pitch: p });
              }}
            >
              {formatPitchName(p)}
            </Button>
          ))}
        </div>
      )}
      <div className={styles.actions}>
        <Button
          onClick={() => {
            dispatch({ type: 'undo' });
          }}
          disabled={state.undo.length === 0}
        >
          Undo
        </Button>
        <Button
          onClick={() => {
            dispatch({ type: 'clear' });
          }}
          disabled={state.columns.length === 0}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
