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
 * - **Rhythm** (M5b, with the `rhythm` prop): a palette of note values, dot, rest, tie and triplet, or
 *   number keys as in MuseScore (5 quarter, 4 eighth, . dot, 0 rest, T tie, U triplet). On a rhythm-only
 *   staff a number key (or a palette value) adds a note; Space, a click right of the last note or any
 *   played key adds another of the same. A line under the staff counts the beats written.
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
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  type PitchName,
  samePitch,
} from '../../../engine/pitch';
import {
  meterOf,
  type NoteValue,
  type RhythmEvent,
  type TimeSignature,
} from '../../../engine/rhythm';
import { useServices } from '../../../app/useServices';
import { Button } from '../Button';
import { EntryHelp } from './EntryHelp';
import { Staff } from '../Staff/Staff';
import type { StaffColumn, StaffLayout } from '../Staff/types';
import { hitTest, keyToAction, VALUE_KEYS } from './entryInput';
import {
  type EntryAction,
  type EntryContext,
  entryReducer,
  entryRhythm,
  entryValue,
  initialEntry,
  spellingOptions,
} from './entryModel';
import { rhythmStatus } from './rhythmStatus';
import { usePress } from './usePress';
import styles from './StaffEntry.module.css';

/** Write rhythm too (M5b). */
export interface StaffEntryRhythm {
  timeSignature: TimeSignature;
  /** A one-line staff: only durations count. */
  rhythmOnly?: boolean;
  /** Bars the answer should fill, for the beat count under the staff. */
  bars?: number;
}

/** Palette values, longest first, with their number keys. */
const PALETTE: { value: NoteValue; label: string }[] = [
  { value: 'w', label: 'Whole' },
  { value: 'h', label: 'Half' },
  { value: 'q', label: 'Quarter' },
  { value: '8', label: '8th' },
  { value: '16', label: '16th' },
];
const KEY_OF = Object.fromEntries(Object.entries(VALUE_KEYS).map(([k, v]) => [v, k]));

export interface StaffEntryProps {
  clef: Clef | 'grand';
  keySignature?: KeyContext;
  /** Accessible name, e.g. "Your answer". */
  label: string;
  maxNotesPerColumn?: number;
  maxColumns?: number;
  initial?: Pitch[][];
  /** How many of the `initial` columns stay as they are: they can't be edited, and Clear leaves them (M10). */
  lockedColumns?: number;
  /** Spell played notes like these when they sound the same, in any octave. */
  playedAs?: readonly PitchName[];
  onChange?: (columns: Pitch[][]) => void;
  rhythm?: StaffEntryRhythm;
  /** Rhythm-only staff: the notes and rests it starts with. */
  initialRhythm?: RhythmEvent[];
  /** The rhythm as written, one event per column (rhythm mode). */
  onRhythmChange?: (events: RhythmEvent[]) => void;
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
  lockedColumns = 0,
  playedAs,
  onChange,
  rhythm,
  initialRhythm,
  onRhythmChange,
}: StaffEntryProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const { midi } = useServices();
  const root = useRef<HTMLDivElement>(null);
  const layout = useRef<StaffLayout | null>(null);
  const [focused, setFocused] = useState(false);

  const timeSignature = rhythm?.timeSignature;
  const rhythmOnly = rhythm?.rhythmOnly ?? false;
  const ctx: EntryContext = useMemo(
    () => ({
      clef: clef === 'grand' ? 'treble' : clef,
      key: keySignature,
      maxNotesPerColumn: rhythmOnly ? 1 : maxNotesPerColumn,
      maxColumns,
      lockedColumns,
      ...(playedAs ? { playedAs } : {}),
      ...(timeSignature ? { rhythm: { timeSignature, rhythmOnly } } : {}),
    }),
    [
      clef,
      keySignature,
      maxNotesPerColumn,
      maxColumns,
      lockedColumns,
      playedAs,
      timeSignature,
      rhythmOnly,
    ],
  );
  const [state, dispatchRaw] = useReducer(
    (s: ReturnType<typeof initialEntry>, a: EntryAction) => entryReducer(s, a, ctx),
    null,
    () => initialEntry(initial ?? [], initialRhythm),
  );
  const dispatch = useCallback((a: EntryAction) => {
    dispatchRaw(a);
  }, []);

  const onChangeRef = useRef(onChange);
  const onRhythmChangeRef = useRef(onRhythmChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    onRhythmChangeRef.current = onRhythmChange;
  });
  const value = useMemo(() => entryValue(state), [state]);
  const events = useMemo(() => (timeSignature ? entryRhythm(state) : []), [state, timeSignature]);
  const firstRender = useRef(true);
  // A layout effect, so the value is reported during the same commit: an Enter pressed right after
  // the last key must check what's on the staff, not the value before it.
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    onChangeRef.current?.(value);
    onRhythmChangeRef.current?.(events);
  }, [value, events]);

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
    const out: StaffColumn[] = state.columns.map((notes, c) => {
      const r = timeSignature ? state.rhythm[c] : undefined;
      const selectedColumn = focused && state.selected?.column === c;
      return {
        notes: notes.map((pitch, n) => ({
          pitch,
          mark: selectedColumn && state.selected?.note === n ? 'selected' : undefined,
        })),
        ...(r
          ? {
              duration: r.duration,
              ...(r.rest ? { rest: true } : {}),
              ...(r.tie ? { tie: true } : {}),
              // Rests and rhythm-only notes are marked as a whole column.
              ...(selectedColumn && (rhythmOnly || r.rest) ? { mark: 'selected' as const } : {}),
            }
          : {}),
      };
    });
    // A free slot after the last note, so there's somewhere to click for the next one.
    const last = state.columns.at(-1);
    if ((!last || last.length > 0) && out.length < maxColumns) out.push({ notes: [] });
    return out;
  }, [state, focused, maxColumns, timeSignature, rhythmOnly]);

  // On a staff that scrolls, keep the selected note (or the last one) in view, and the free slot after it. Only when the
  // notes or the selection change: the reader may have scrolled elsewhere.
  const followed = useRef<typeof state | null>(null);
  const follow = (l: StaffLayout) => {
    const scroller = root.current?.querySelector<HTMLElement>('figure > div');
    if (!scroller || followed.current === state) return;
    followed.current = state;
    const at = state.selected?.column ?? state.columns.length - 1;
    const x = l.columnX[at];
    if (x === undefined) return;
    const right = Math.max(x, l.columnX[at + 1] ?? x) + 30;
    if (right > scroller.scrollLeft + scroller.clientWidth)
      scroller.scrollLeft = right - scroller.clientWidth;
    if (x - 50 < scroller.scrollLeft) scroller.scrollLeft = Math.max(0, x - 50);
  };

  const onPress = (e: React.MouseEvent<HTMLDivElement>) => {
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

  const press = usePress(onPress);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const action = keyToAction(e, { rhythm: !!timeSignature });
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    dispatch(action);
  };

  // A rhythm-only staff's notes have no real pitch to spell.
  const spellings = rhythmOnly ? [] : spellingOptions(state);
  const selected = state.selected
    ? state.columns[state.selected.column]?.[state.selected.note]
    : undefined;

  const status = rhythmOnly
    ? state.selected && state.selected.column < lockedColumns
      ? 'The given notes stay as they are; new notes go after them.'
      : state.selected
        ? 'A note is selected: . dots it, 0 makes it a rest, T ties it to the next, Backspace deletes it; new notes go after it.'
        : 'Type a number for a note value (5 quarter, 4 eighth), click the staff, or tap a key.'
    : state.selected
      ? 'A note is selected: ↑/↓ moves it, #/- changes its accidental, R respells, Backspace deletes.'
      : 'Click the staff, type A–G, or play notes.';
  const tupletName =
    timeSignature && meterOf(timeSignature)?.kind === 'compound' ? 'Duplet' : 'Triplet';
  const count = timeSignature ? rhythmStatus(events, timeSignature, rhythm.bars ?? 1) : null;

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
      {...press}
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
        {...(timeSignature ? { rhythm: { timeSignature, rhythmOnly } } : {})}
        // Room for an accidental on every note, as in `staffWidth`. A rhythm is spaced by its durations.
        {...(rhythm ? {} : { minWidth: 64 + columns.length * 44 + (keySignature ? 60 : 0) })}
        label={label}
        onLayout={(l) => {
          layout.current = l;
          follow(l);
        }}
      />
      {count && (
        <p className={styles.count} data-state={count.state} aria-live="polite">
          {count.text}
        </p>
      )}
      {timeSignature && (
        <div className={styles.palette} role="group" aria-label="Note values">
          {PALETTE.map((p) => (
            <Button
              key={p.value}
              pressed={state.input.value === p.value}
              aria-label={`${p.label} note (${KEY_OF[p.value] ?? ''})`}
              onClick={() => {
                dispatch({ type: 'duration', value: p.value });
              }}
            >
              {p.label} <kbd>{KEY_OF[p.value]}</kbd>
            </Button>
          ))}
          <span className={styles.paletteGap} />
          <Button
            onClick={() => {
              dispatch({ type: 'dot' });
            }}
          >
            Dot <kbd>.</kbd>
          </Button>
          <Button
            onClick={() => {
              dispatch({ type: 'rest' });
            }}
          >
            Rest <kbd>0</kbd>
          </Button>
          <Button
            onClick={() => {
              dispatch({ type: 'tie' });
            }}
          >
            Tie <kbd>T</kbd>
          </Button>
          <Button
            pressed={state.input.tuplet}
            onClick={() => {
              dispatch({ type: 'tuplet' });
            }}
          >
            {tupletName} <kbd>U</kbd>
          </Button>
        </div>
      )}
      <EntryHelp
        id={helpId}
        focused={focused}
        status={status}
        idle="Click here or press Tab to write on the staff."
      >
        {rhythmOnly ? (
          <span className={styles.keys}>
            <kbd>7</kbd> whole · <kbd>6</kbd> half · <kbd>5</kbd> quarter · <kbd>4</kbd> 8th ·{' '}
            <kbd>3</kbd> 16th · <kbd>.</kbd> dot · <kbd>0</kbd> rest · <kbd>T</kbd> tie ·{' '}
            <kbd>U</kbd> {tupletName.toLowerCase()}s on/off · <kbd>Space</kbd> another ·{' '}
            <kbd>←</kbd>/<kbd>→</kbd> select · <kbd>⌫</kbd> delete · <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd>{' '}
            undo
          </span>
        ) : (
          <span className={styles.keys}>
            <kbd>A</kbd>–<kbd>G</kbd> note · <kbd>↑</kbd>/<kbd>↓</kbd> step (<kbd>Shift</kbd>{' '}
            octave) · <kbd>#</kbd> <kbd>-</kbd> <kbd>N</kbd> accidentals · <kbd>R</kbd> respell ·{' '}
            <kbd>Space</kbd> next · <kbd>⌫</kbd> delete · <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd> undo
            {timeSignature && (
              <>
                {' '}
                · <kbd>3</kbd>–<kbd>7</kbd> note value · <kbd>.</kbd> dot · <kbd>0</kbd> rest ·{' '}
                <kbd>T</kbd> tie
              </>
            )}
          </span>
        )}
      </EntryHelp>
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
          disabled={state.columns.length <= lockedColumns}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
