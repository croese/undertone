/**
 * KeySignatureEntry: write a key signature by placing sharps or flats on an empty staff (M2b).
 *
 * Click a line or space to add the current kind of accidental there, or type letters to put each one
 * where it belongs for this clef (`#` or a starting `b` picks sharps or flats). Backspace removes the
 * last one. The answer keeps the order and places exactly as written, so the checker can say what's
 * off (order, line or space, type, count). Key handling is in keySignatureModel.ts.
 *
 * The staff is drawn by Staff with no key signature; the accidentals are an SVG overlay at the same
 * coordinates (from the layout Staff reports), so they can sit anywhere, even in the wrong place.
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { Clef } from '../../../engine/notation';
import type { PlacedAccidental } from '../../../exercises/framework/types';
import { Button } from '../Button';
import { Staff } from '../Staff/Staff';
import type { StaffColumn, StaveLayout } from '../Staff/types';
import {
  describeAccidentals,
  initialKeySignature,
  keySignatureKey,
  type KeySignatureState,
  place,
  removeLast,
} from './keySignatureModel';
import styles from './KeySignatureEntry.module.css';

export interface KeySignatureEntryProps {
  clef: Clef;
  label: string;
  maxAccidentals: number;
  onChange?: (accidentals: PlacedAccidental[]) => void;
  disabled?: boolean;
}

interface Overlay {
  stave: StaveLayout;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The staff itself stays empty (a stable array, so Staff doesn't redraw on every render). */
const NO_COLUMNS: StaffColumn[] = [];

/** Horizontal room per accidental, in line spaces (VexFlow's own key signatures are about this). */
const STEP = 1.3;

export function KeySignatureEntry({
  clef,
  label,
  maxAccidentals,
  onChange,
  disabled = false,
}: KeySignatureEntryProps) {
  const helpId = `${useId()}-help`;
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<KeySignatureState>(initialKeySignature);
  const [overlay, setOverlay] = useState<Overlay | null>(null);

  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });
  const firstRender = useRef(true);
  // A layout effect, so the value is reported during the same commit: an Enter pressed right after
  // the last key must check what's on the staff, not the value before it.
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    onChangeRef.current?.(state.accidentals);
  }, [state.accidentals]);

  const update = (next: KeySignatureState) => {
    if (!disabled) setState(next);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const next = keySignatureKey(state, e.key, clef, maxAccidentals);
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    update(next);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!overlay) return;
    const svg = box.current?.querySelector('svg[data-overlay]');
    if (!svg || !(e.target as Element).closest('figure, svg[data-overlay]')) return;
    const rect = svg.getBoundingClientRect();
    const { middleY, lineSpacing } = overlay.stave;
    const position = Math.round((middleY - (e.clientY - rect.top)) / (lineSpacing / 2));
    update(place(state, position, maxAccidentals));
  };

  const measure = (stave: StaveLayout | undefined, height: number) => {
    const svg = box.current?.querySelector('figure svg');
    const root = box.current;
    if (!stave || !svg || !root) return;
    const s = svg.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    setOverlay({
      stave,
      left: s.left - r.left,
      top: s.top - r.top,
      width: s.width,
      height,
    });
  };

  const typeName = state.type > 0 ? 'sharps' : 'flats';
  return (
    <div
      className={styles.entry}
      tabIndex={0}
      role="group"
      aria-label={label}
      aria-describedby={helpId}
      data-note-entry=""
      onKeyDown={onKeyDown}
    >
      <div ref={box} className={styles.staff} onPointerDown={onPointerDown}>
        <Staff
          clef={clef}
          columns={NO_COLUMNS}
          label={`${label}: ${describeAccidentals(state.accidentals, clef)}`}
          onLayout={(l) => {
            measure(l.staves[0], l.height);
          }}
        />
        {overlay && (
          <svg
            data-overlay=""
            className={styles.overlay}
            style={{ left: overlay.left, top: overlay.top }}
            width={overlay.width}
            height={overlay.height}
            aria-hidden="true"
          >
            {state.accidentals.map((a, i) => {
              const { middleY, lineSpacing, noteStartX } = overlay.stave;
              const x = noteStartX + lineSpacing * (1.4 + STEP * i);
              // A flat's bowl, not its stem, sits on the line or space: draw it a little higher.
              const y =
                middleY -
                a.position * (lineSpacing / 2) -
                (a.accidental < 0 ? lineSpacing * 0.45 : 0);
              return (
                <text
                  key={i}
                  x={x}
                  y={y}
                  fontSize={lineSpacing * 3}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {a.accidental > 0 ? '♯' : '♭'}
                </text>
              );
            })}
          </svg>
        )}
      </div>
      <p id={helpId} className={styles.help}>
        Placing <strong>{typeName}</strong> ({state.accidentals.length} of up to {maxAccidentals}).
        Click a line or space, or type the letters: start with <kbd>#</kbd> for sharps or{' '}
        <kbd>b</kbd> for flats (<kbd>b</kbd> <kbd>b</kbd> <kbd>e</kbd> = B♭ E♭). <kbd>⌫</kbd>{' '}
        removes the last one.
      </p>
      <div className={styles.actions} role="group" aria-label="Accidental type">
        <Button
          pressed={state.type > 0}
          disabled={disabled}
          onClick={() => {
            update({ ...state, type: 1, prefixed: false });
          }}
        >
          ♯ Sharps
        </Button>
        <Button
          pressed={state.type < 0}
          disabled={disabled}
          onClick={() => {
            update({ ...state, type: -1, prefixed: false });
          }}
        >
          ♭ Flats
        </Button>
        <Button
          disabled={disabled || state.accidentals.length === 0}
          onClick={() => {
            update(removeLast(state));
          }}
        >
          Remove last
        </Button>
        <Button
          disabled={disabled || state.accidentals.length === 0}
          onClick={() => {
            update({ ...initialKeySignature, type: state.type });
          }}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
