/**
 * Writing a species counterpoint against a cantus firmus (M7c). The c.f. and the counterpoint are drawn on
 * two staves, the counterpoint in its species' fixed rhythm with a slot per note to write: notes go in by
 * clicking, typing A–G or playing, as on every staff (`cpModel.ts` has the rules). `marks` colours notes
 * (the checker's findings); a long line scrolls sideways, following the selected slot.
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
import { useServices } from '../../../app/useServices';
import {
  cpClefs,
  type CpExercise,
  type CpLine,
  type CpMark,
  cpStaffLines,
  modeKey,
} from '../../../engine/counterpoint';
import { formatPitch } from '../../../engine/pitch';
import { Button } from '../Button';
import { EntryHelp } from '../StaffEntry/EntryHelp';
import { usePress } from '../StaffEntry/usePress';
import { Staff } from '../Staff/Staff';
import type { StaffLayout } from '../Staff/types';
import { keyToAction } from '../StaffEntry/entryInput';
import entryStyles from '../StaffEntry/StaffEntry.module.css';
import {
  type CpEntryAction,
  type CpEntryContext,
  cpEntryReducer,
  initialCpEntry,
  nextSlot,
} from './cpModel';

export interface CounterpointEntryProps {
  exercise: CpExercise;
  /** Accessible name, e.g. "Your counterpoint". */
  label: string;
  initial?: CpLine;
  onChange?: (line: CpLine) => void;
  /** Marks by slot (the checker's findings). */
  marks?: readonly (CpMark | undefined)[];
  /** Marks on the c.f.'s notes, by bar. */
  cfMarks?: readonly (CpMark | undefined)[];
}

let lastFocusedEntry: string | null = null;

export function CounterpointEntry({
  exercise,
  label,
  initial,
  onChange,
  marks,
  cfMarks,
}: CounterpointEntryProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const { midi } = useServices();
  const root = useRef<HTMLDivElement>(null);
  const layout = useRef<StaffLayout | null>(null);
  const [focused, setFocused] = useState(false);
  const lines0 = useMemo(() => cpStaffLines(exercise, []), [exercise]);
  const count = lines0.flatMap((l) => l.notes).filter((n) => n.slot !== undefined).length;
  const ctx: CpEntryContext = useMemo(
    () => ({ exercise, key: modeKey(exercise.mode), clef: cpClefs(exercise).cp }),
    [exercise],
  );
  const [state, dispatchRaw] = useReducer(
    (s: ReturnType<typeof initialCpEntry>, a: CpEntryAction) => cpEntryReducer(s, a, ctx),
    null,
    () => initialCpEntry(count, initial),
  );
  const dispatch = useCallback((a: CpEntryAction) => {
    dispatchRaw(a);
  }, []);

  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });
  const firstRender = useRef(true);
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    onChangeRef.current?.(state.notes);
  }, [state.notes]);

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

  const cursor = nextSlot(state);
  const lines = useMemo(() => {
    const shown = (marks ?? []).slice();
    if (focused && state.notes[state.selected]) shown[state.selected] = 'selected';
    const out = cpStaffLines(exercise, state.notes, shown, cfMarks);
    // Where the next note goes, while it's empty: a cross on the middle line.
    if (focused && !state.notes[cursor]) {
      for (const line of out)
        for (const n of line.notes)
          if (n.slot === cursor) Object.assign(n, { cursor: true, mark: 'selected' });
    }
    return out;
  }, [exercise, state, marks, cfMarks, focused, cursor]);

  // Keep the selected slot in view on a staff that scrolls.
  const follow = (l: StaffLayout) => {
    const x = l.columnX[state.selected];
    const scroller = root.current?.querySelector<HTMLElement>('figure > div');
    if (x === undefined || !scroller) return;
    if (x < scroller.scrollLeft + 60 || x > scroller.scrollLeft + scroller.clientWidth - 60)
      scroller.scrollLeft = Math.max(0, x - scroller.clientWidth / 2);
  };

  const cpStave = lines.findIndex((l) => l.name === 'Counterpoint');
  const onPress = (e: React.MouseEvent<HTMLDivElement>) => {
    const svg = (e.target as Element).closest('figure')?.querySelector('svg');
    const l = layout.current;
    if (!svg || !l || l.columnX.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const [x, y] = [e.clientX - rect.left, e.clientY - rect.top];
    let slot = 0;
    l.columnX.forEach((cx, i) => {
      if (Math.abs(cx - x) < Math.abs((l.columnX[slot] ?? Infinity) - x)) slot = i;
    });
    const stave = l.staves[cpStave];
    const other = l.staves[1 - cpStave];
    // A click nearer the c.f.'s staff only selects the slot.
    if (!stave || (other && Math.abs(other.middleY - y) < Math.abs(stave.middleY - y))) {
      dispatch({ type: 'select', slot });
      return;
    }
    const position = Math.round((stave.middleY - y) / (stave.lineSpacing / 2));
    dispatch({ type: 'toggleAt', column: slot, position, clef: stave.clef });
  };

  const press = usePress(onPress);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const action = keyToAction(e);
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    dispatch(action);
  };

  const selected = state.notes[state.selected];
  const written = state.notes.filter(Boolean).length;
  const status = selected
    ? `Note ${String(state.selected + 1)} of ${String(count)}, ${formatPitch(selected)}, is selected: ↑/↓ moves it, Backspace takes it away, a letter writes the next note.`
    : `Note ${String(cursor + 1)} of ${String(count)} is next: type a letter, play it, or click the staff.`;

  return (
    <div
      ref={root}
      className={entryStyles.entry}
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
        clef="treble"
        keySignature={ctx.key}
        columns={[]}
        lines={lines}
        label={label}
        onLayout={(l) => {
          layout.current = l;
          follow(l);
        }}
      />
      <EntryHelp
        id={helpId}
        focused={focused}
        status={status}
        idle="Click here or press Tab to write the counterpoint."
      >
        <span className={entryStyles.keys}>
          <kbd>A</kbd>–<kbd>G</kbd> next note · <kbd>←</kbd>/<kbd>→</kbd> select · <kbd>↑</kbd>/
          <kbd>↓</kbd> step (<kbd>Shift</kbd> octave) · <kbd>#</kbd> <kbd>-</kbd> <kbd>N</kbd>{' '}
          accidentals · <kbd>⌫</kbd> delete · <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd> undo
        </span>
      </EntryHelp>
      <p className={entryStyles.count}>
        {written} of {count} notes written.
      </p>
      <div className={entryStyles.actions}>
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
          disabled={written === 0}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
