/**
 * On-screen piano (presentational). It shows held/sounding/latched notes and reports presses via
 * callbacks; it doesn't know about MIDI or audio (KeyboardDock connects it).
 *
 * Pointer handling: each pointer (mouse, finger, pen) is tracked separately, so multi-touch chords
 * work on tablets, and dragging across keys glides from note to note. In latch mode a press toggles
 * the key instead.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { midiToSharpName, pitchClassOf } from '../../../engine/midi';
import { pianoLayout } from './layout';
import styles from './PianoKeyboard.module.css';

export interface PianoKeyboardProps {
  low: number;
  high: number;
  held?: readonly number[];
  sounding?: readonly number[];
  latched?: readonly number[];
  latch?: boolean;
  /** Extra label per key (e.g. the computer-keyboard key that plays it). */
  keyLabel?: (midi: number) => string | null;
  /** Scroll so this note is at the left edge on first render (default: low). */
  initialScrollTo?: number;
  /** Keep these notes in view when they change (e.g. the computer keyboard's current octave). */
  keepInView?: readonly number[];
  /** Bring this range (lowest, highest note) into view when it changes, centred if it isn't already. */
  showRange?: readonly [number, number] | null;
  onPress?: (midi: number) => void;
  onRelease?: (midi: number) => void;
  onToggle?: (midi: number) => void;
}

const EMPTY: readonly number[] = [];

export function PianoKeyboard({
  low,
  high,
  held = EMPTY,
  sounding = EMPTY,
  latched = EMPTY,
  latch = false,
  keyLabel,
  initialScrollTo,
  keepInView = EMPTY,
  showRange = null,
  onPress,
  onRelease,
  onToggle,
}: PianoKeyboardProps) {
  const layout = useMemo(() => pianoLayout(low, high), [low, high]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const keyRefs = useRef(new Map<number, HTMLDivElement>());
  /** pointerId → the note that pointer is holding. */
  const pointers = useRef(new Map<number, number>());

  const heldSet = useMemo(() => new Set(held), [held]);
  const soundingSet = useMemo(() => new Set(sounding), [sounding]);
  const latchedSet = useMemo(() => new Set(latched), [latched]);

  // Initial scroll position.
  useLayoutEffect(() => {
    const el = keyRefs.current.get(initialScrollTo ?? low);
    const scroller = scrollerRef.current;
    if (el && scroller) scroller.scrollLeft = el.offsetLeft;
    // Only on mount: later scrolling is the user's (or keepInView's) business.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow played notes / the QWERTY octave so they don't happen off-screen.
  const followKey = [...keepInView, ...held].join(',');
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || followKey === '') return;
    const notes = followKey.split(',').map(Number);
    const els = notes
      .map((n) => keyRefs.current.get(n))
      .filter((e): e is HTMLDivElement => e !== undefined);
    if (els.length === 0) return;
    const left = Math.min(...els.map((e) => e.offsetLeft));
    const right = Math.max(...els.map((e) => e.offsetLeft + e.offsetWidth));
    const viewLeft = scroller.scrollLeft;
    const viewRight = viewLeft + scroller.clientWidth;
    if (left < viewLeft) scroller.scrollTo({ left: left - 8, behavior: 'smooth' });
    else if (right > viewRight) {
      scroller.scrollTo({ left: right - scroller.clientWidth + 8, behavior: 'smooth' });
    }
  }, [followKey]);

  // A drill's play question: scroll its notes into view (e.g. bass clef notes below C3).
  const rangeKey = showRange ? showRange.join(',') : '';
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || rangeKey === '') return;
    const [lowNote, highNote] = rangeKey.split(',').map(Number) as [number, number];
    const first = keyRefs.current.get(lowNote);
    const last = keyRefs.current.get(highNote);
    if (!first || !last) return;
    const left = first.offsetLeft;
    const right = last.offsetLeft + last.offsetWidth;
    const viewLeft = scroller.scrollLeft;
    if (left >= viewLeft && right <= viewLeft + scroller.clientWidth) return;
    const centre = (left + right) / 2 - scroller.clientWidth / 2;
    scroller.scrollTo({ left: Math.max(0, centre), behavior: 'smooth' });
  }, [rangeKey]);

  const midiFromEvent = (e: PointerEvent): number | null => {
    const target = (e.target as Element).closest<HTMLElement>('[data-midi]');
    return target ? Number(target.dataset.midi) : null;
  };

  const releasePointer = (pointerId: number) => {
    const midi = pointers.current.get(pointerId);
    if (midi === undefined) return;
    pointers.current.delete(pointerId);
    onRelease?.(midi);
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const midi = midiFromEvent(e);
    if (midi === null) return;
    e.preventDefault(); // no text selection or focus steal
    if (latch) {
      onToggle?.(midi);
      return;
    }
    // Touch pointers are captured by the first element by default; release so gliding works.
    const el = e.target as Element;
    if (typeof el.releasePointerCapture === 'function' && el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
    pointers.current.set(e.pointerId, midi);
    onPress?.(midi);
  };

  const handlePointerOver = (e: PointerEvent) => {
    const current = pointers.current.get(e.pointerId);
    if (current === undefined) return;
    const midi = midiFromEvent(e);
    if (midi === null || midi === current) return;
    pointers.current.set(e.pointerId, midi);
    onRelease?.(current);
    onPress?.(midi);
  };

  const handlePointerEnd = (e: PointerEvent) => {
    releasePointer(e.pointerId);
  };

  const keyClass = (base: string | undefined, midi: number) =>
    [
      base,
      latchedSet.has(midi)
        ? styles.latched
        : heldSet.has(midi)
          ? styles.held
          : soundingSet.has(midi)
            ? styles.sounding
            : '',
    ]
      .filter(Boolean)
      .join(' ');

  const setKeyRef = (midi: number) => (el: HTMLDivElement | null) => {
    if (el) keyRefs.current.set(midi, el);
    else keyRefs.current.delete(midi);
  };

  return (
    <div className={styles.scroller} ref={scrollerRef}>
      <div
        className={styles.keys}
        role="group"
        aria-label={`Piano keyboard, ${midiToSharpName(low)} to ${midiToSharpName(high)}`}
        onPointerDown={handlePointerDown}
        onPointerOver={handlePointerOver}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onContextMenu={(e) => {
          e.preventDefault();
        }}
      >
        {layout.whites.map(({ midi }) => {
          const label = keyLabel?.(midi);
          return (
            <div
              key={midi}
              ref={setKeyRef(midi)}
              data-midi={midi}
              data-state={stateName(midi, heldSet, soundingSet, latchedSet)}
              className={keyClass(styles.white, midi)}
              title={midiToSharpName(midi)}
            >
              {label ? <span className={styles.qwertyLabel}>{label}</span> : null}
              {pitchClassOf(midi) === 0 ? (
                <span className={styles.noteName}>{midiToSharpName(midi)}</span>
              ) : null}
            </div>
          );
        })}
        {layout.blacks.map(({ midi, center }) => {
          const label = keyLabel?.(midi);
          return (
            <div
              key={midi}
              ref={setKeyRef(midi)}
              data-midi={midi}
              data-state={stateName(midi, heldSet, soundingSet, latchedSet)}
              className={keyClass(styles.black, midi)}
              style={{ left: `calc(${center} * var(--white-w))` }}
              title={midiToSharpName(midi)}
            >
              {label ? <span className={styles.qwertyLabel}>{label}</span> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function stateName(
  midi: number,
  held: Set<number>,
  sounding: Set<number>,
  latched: Set<number>,
): string {
  if (latched.has(midi)) return 'latched';
  if (held.has(midi)) return 'held';
  if (sounding.has(midi)) return 'sounding';
  return 'idle';
}
