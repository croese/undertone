/**
 * Four-part entry on a grand staff (M7): soprano and alto on the treble staff, tenor and bass on the bass
 * staff, drawn as a chorale. Notes go in by clicking, typing A–G, or playing (four keys together make a
 * column; one key at a time fills it), and are given voices by register (`satbModel.ts`). A selected note
 * can be moved to another voice with the S/A/T/B buttons or Shift+1–4, so a crossing can be written.
 *
 * `marks` colours notes (the checker's findings, M7) and `under` puts text under each column (the numerals
 * to realize). With `offerNcts` (M7b), a selected note gets a menu of the non-chord tones that fit it ("pick and
 * place"); with `notesLocked` the chord tones are given and only NCTs can be added. The editing rules are in the pure `satbReducer`; this component wires input to it, the same
 * way StaffEntry does.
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
import { formatPitch, formatPitchName, samePitch } from '../../../engine/pitch';
import { useServices } from '../../../app/useServices';
import { Button } from '../Button';
import { EntryHelp } from '../StaffEntry/EntryHelp';
import { Staff } from '../Staff/Staff';
import type { NoteMark, StaffColumn, StaffLayout } from '../Staff/types';
import { hitTest, keyToAction } from '../StaffEntry/entryInput';
import entryStyles from '../StaffEntry/StaffEntry.module.css';
import {
  initialSatb,
  type NctSlots,
  nctMenu,
  type SatbAction,
  type SatbContext,
  satbNcts,
  satbReducer,
  satbSpellings,
  satbValue,
  type Slots,
  voiceName,
} from './satbModel';
import styles from './SatbEntry.module.css';

export interface SatbEntryProps {
  keySignature?: KeyContext;
  /** Accessible name, e.g. "Your four parts". */
  label: string;
  maxColumns?: number;
  initial?: Slots[];
  /** The `initial` notes are given (a drill's bass): Clear goes back to them. */
  keepGiven?: boolean;
  onChange?: (columns: Slots[], ncts: NctSlots[]) => void;
  /** Offer the non-chord tones that fit the selected note (M7b). */
  offerNcts?: boolean;
  /** The notes are given and can't change: only non-chord tones can be added (the embellish drill). */
  notesLocked?: boolean;
  /** Text under each column: the numerals to realize. */
  under?: readonly string[];
  /** Marks by column, then voice (0 bass … 3 soprano). */
  marks?: readonly (readonly (NoteMark | undefined)[] | undefined)[];
}

/** Voice buttons, soprano first as they read on the page; the number key selects, Shift+number moves. */
const VOICE_BUTTONS = [
  { voice: 3, letter: 'S', key: '1' },
  { voice: 2, letter: 'A', key: '2' },
  { voice: 1, letter: 'T', key: '3' },
  { voice: 0, letter: 'B', key: '4' },
] as const;

/** The voice-button for a number key (on a US keyboard, Shift+1 is "!", so `code` is read too). */
function voiceForKey(e: React.KeyboardEvent): number | null {
  const digit = /^Digit([1-4])$/.exec(e.code)?.[1] ?? (/^[1-4]$/.test(e.key) ? e.key : null);
  const found = VOICE_BUTTONS.find((b) => b.key === digit);
  return found ? found.voice : null;
}

let lastFocusedEntry: string | null = null;

export function SatbEntry({
  keySignature,
  label,
  maxColumns = 8,
  initial,
  keepGiven = false,
  onChange,
  under = [],
  marks,
  offerNcts = false,
  notesLocked = false,
}: SatbEntryProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const { midi } = useServices();
  const root = useRef<HTMLDivElement>(null);
  const layout = useRef<StaffLayout | null>(null);
  const [xs, setXs] = useState<number[]>([]);
  const [focused, setFocused] = useState(false);
  const ctx: SatbContext = useMemo(
    () => ({ ...(keySignature ? { key: keySignature } : {}), maxColumns, notesLocked }),
    [keySignature, maxColumns, notesLocked],
  );
  const [state, dispatchRaw] = useReducer(
    (s: ReturnType<typeof initialSatb>, a: SatbAction) => satbReducer(s, a, ctx),
    null,
    () => initialSatb(initial ?? [], keepGiven),
  );
  const dispatch = useCallback((a: SatbAction) => {
    dispatchRaw(a);
  }, []);

  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });
  const value = useMemo(() => satbValue(state), [state]);
  const ncts = useMemo(() => satbNcts(state), [state]);
  const firstRender = useRef(true);
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    onChangeRef.current?.(value, ncts);
  }, [value, ncts]);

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
    const out: StaffColumn[] = state.columns.map((slots, c) => ({
      notes: slots.flatMap((pitch, v) => {
        if (!pitch) return [];
        const selected = focused && state.selected?.column === c && state.selected.voice === v;
        const mark = selected ? 'selected' : marks?.[c]?.[v];
        const nct = state.ncts[c]?.[v];
        return [
          {
            pitch,
            voice: voiceName(v),
            ...(mark ? { mark } : {}),
            ...(nct ? { nct: { pitch: nct.pitch, onBeat: nct.onBeat } } : {}),
          },
        ];
      }),
    }));
    // A free slot after the last column, so there's somewhere to click for the next one.
    const last = state.columns.at(-1);
    if (!notesLocked && (!last || last.some((p) => p !== null)) && out.length < maxColumns)
      out.push({ notes: [] });
    return out;
  }, [state, focused, marks, maxColumns, notesLocked]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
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
    const voice = voiceForKey(e);
    if (voice !== null && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      dispatch(e.shiftKey ? { type: 'assignVoice', voice } : { type: 'selectVoice', voice });
      return;
    }
    const action = keyToAction(e);
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    dispatch(action);
  };

  const sel = state.selected;
  const selected = sel ? state.columns[sel.column]?.[sel.voice] : undefined;
  const spellings = notesLocked ? [] : satbSpellings(state);
  const menu = offerNcts ? nctMenu(state, keySignature) : [];
  const current = sel ? (state.ncts[sel.column]?.[sel.voice] ?? null) : null;
  const status = notesLocked
    ? selected
      ? `The ${voiceName(sel?.voice ?? 0)}'s ${formatPitch(selected)} is selected: choose a non-chord tone for it below, or press Backspace to take one away.`
      : 'Click a note, or use ←/→ and 1–4, to select it; then choose a non-chord tone for it.'
    : selected
      ? `The ${voiceName(sel?.voice ?? 0)}'s ${formatPitch(selected)} is selected: ↑/↓ moves it, Shift+1–4 or the buttons give it to another voice, Backspace deletes.`
      : 'Click the staff, type A–G, or play a chord (four keys together) or one note at a time.';

  return (
    <div
      ref={root}
      className={`${entryStyles.entry ?? ''} ${styles.satb ?? ''}`}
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
      <div className={styles.wrap}>
        <Staff
          clef="grand"
          keySignature={keySignature}
          columns={columns}
          label={label}
          onLayout={(l) => {
            layout.current = l;
            setXs((prev) => (prev.join() === l.columnX.join() ? prev : l.columnX));
          }}
        />
        {under.length > 0 && (
          <>
            <div className={styles.under} aria-hidden="true">
              {under.map((text, i) =>
                xs[i] === undefined ? null : (
                  <span key={i} className={styles.label} style={{ left: xs[i] }}>
                    {text}
                  </span>
                ),
              )}
            </div>
            <p className="visually-hidden">Numerals: {under.join(', ')}.</p>
          </>
        )}
      </div>
      <EntryHelp
        id={helpId}
        focused={focused}
        status={status}
        idle="Click here or press Tab to write the four parts."
      >
        {notesLocked ? (
          <span className={entryStyles.keys}>
            <kbd>←</kbd>/<kbd>→</kbd> chord · <kbd>1</kbd>–<kbd>4</kbd> select S A T B ·{' '}
            <kbd>⌫</kbd> remove the non-chord tone · <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd> undo
          </span>
        ) : (
          <span className={entryStyles.keys}>
            <kbd>A</kbd>–<kbd>G</kbd> note · <kbd>↑</kbd>/<kbd>↓</kbd> step (<kbd>Shift</kbd>{' '}
            octave) · <kbd>1</kbd>–<kbd>4</kbd> select S A T B (<kbd>Shift</kbd> moves the note
            there) · <kbd>#</kbd> <kbd>-</kbd> <kbd>N</kbd> accidentals · <kbd>R</kbd> respell ·{' '}
            <kbd>Space</kbd> next · <kbd>⌫</kbd> delete · <kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd> undo
          </span>
        )}
      </EntryHelp>
      {selected && !notesLocked && (
        <div className={entryStyles.spellings} role="group" aria-label="Move the selected note to">
          {VOICE_BUTTONS.map((b) => (
            <Button
              key={b.letter}
              pressed={sel?.voice === b.voice}
              aria-label={`${voiceName(b.voice)} (Shift+${b.key})`}
              onClick={() => {
                dispatch({ type: 'assignVoice', voice: b.voice });
              }}
            >
              {b.letter}
            </Button>
          ))}
        </div>
      )}
      {spellings.length > 1 && selected && (
        <div
          className={entryStyles.spellings}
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
      {selected && sel && offerNcts && (menu.length > 0 || current) && (
        <div
          className={entryStyles.spellings}
          role="group"
          aria-label={`Non-chord tone for the ${voiceName(sel.voice)}'s ${formatPitch(selected)}`}
        >
          {menu.map((o) => (
            <Button
              key={o.id}
              pressed={
                !!current &&
                current.onBeat === o.embellishment.onBeat &&
                samePitch(current.pitch, o.embellishment.pitch)
              }
              onClick={() => {
                dispatch({ type: 'setNct', ...sel, nct: o.embellishment });
              }}
            >
              {o.label} ({formatPitch(o.embellishment.pitch)})
            </Button>
          ))}
          {current && (
            <Button
              onClick={() => {
                dispatch({ type: 'setNct', ...sel, nct: null });
              }}
            >
              No non-chord tone
            </Button>
          )}
        </div>
      )}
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
          disabled={state.columns.length === 0}
        >
          {notesLocked ? 'Remove all' : 'Clear'}
        </Button>
      </div>
    </div>
  );
}
