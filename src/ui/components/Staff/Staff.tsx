/**
 * Staff: draws notes on a treble, bass, alto, tenor or grand staff with a key signature (VexFlow).
 *
 * VexFlow is imported on first use (`renderStaff.ts`), so pages without a staff don't load it. Until it
 * has loaded, the box keeps its height so the page doesn't jump. The drawing is decorative for screen
 * readers; the wrapper carries a text description instead (`describeStaff`).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyContext } from '../../../engine/key';
import { useTheme } from '../../useTheme';
import { describeStaff } from './describeStaff';
import { loadStaffRenderer } from './loadStaffRenderer';
import type { Colours } from './renderStaff';
import { linesHeight, minLinesWidth, systemCount } from './lines';
import type { StaffClef, StaffColumn, StaffLayout, StaffLine, StaffRhythm } from './types';
import styles from './Staff.module.css';

export interface StaffProps {
  clef: StaffClef;
  keySignature?: KeyContext;
  columns: StaffColumn[];
  /** Time signature, rhythm-only staff, beams (M5); used when the columns have durations. */
  rhythm?: StaffRhythm;
  /**
   * Parts on their own staves, each with its own rhythm (M7c, species counterpoint): `clef` and `columns`
   * are then ignored. A staff too long for its container scrolls sideways.
   */
  lines?: StaffLine[];
  /** With `lines`, a new system every this many bars (M8b); by default one system that scrolls. */
  barsPerSystem?: number;
  /**
   * With `barsPerSystem`, fewer bars a system when that many don't fit the container (M8c, PR 22 review); if
   * even one bar is too wide (sixteenths on a phone), the drawing is scaled down to the container's width. The
   * staff then never scrolls. Only for staves you don't click: a scaled staff's layout is in unscaled pixels.
   */
  fitBars?: boolean;
  /** Fixed width in px; by default the staff fills its container. */
  width?: number;
  /** Never narrower than this: a staff that fills its container then scrolls sideways (writing on a phone). */
  minWidth?: number;
  /** Context put before the generated description, e.g. "Your answer" → "Your answer. Treble staff: …". */
  label?: string;
  onLayout?: (layout: StaffLayout) => void;
}

function readColours(el: HTMLElement): Colours {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    ink: 'currentColor',
    marks: {
      selected: v('--color-accent', '#4f6ff0'),
      correct: v('--color-success', '#1a7f37'),
      wrong: v('--color-danger', '#cf222e'),
      expected: v('--color-text-muted', '#59636e'),
      warning: v('--color-warning', '#9a6700'),
    },
  };
}

const MIN_HEIGHT = { grand: 270, single: 180, rhythm: 120 };

export function Staff({
  clef,
  keySignature,
  columns,
  lines,
  barsPerSystem: maxBars,
  fitBars = false,
  rhythm,
  width,
  minWidth = 0,
  label,
  onLayout,
}: StaffProps) {
  const box = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  const fit = width ?? measured;
  let barsPerSystem = maxBars;
  if (fitBars && lines && barsPerSystem && fit > 0)
    while (barsPerSystem > 1 && minLinesWidth(lines, barsPerSystem) > fit) barsPerSystem--;
  const effectiveWidth =
    fit > 0 ? Math.max(fit, lines ? minLinesWidth(lines, barsPerSystem) : minWidth) : fit;
  // One bar a system still too wide: draw it at its width and show it scaled to the box.
  const scale = fitBars && lines && fit > 0 && effectiveWidth > fit ? fit / effectiveWidth : 1;
  const [error, setError] = useState(false);
  const theme = useTheme();
  const onLayoutRef = useRef(onLayout);
  useLayoutEffect(() => {
    onLayoutRef.current = onLayout;
  });

  // Follow the container's width unless a width was given. ResizeObserver reports the first size
  // as soon as it starts observing.
  useEffect(() => {
    const el = box.current;
    if (width !== undefined || !el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      setMeasured(el.clientWidth);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [width]);

  useEffect(() => {
    const el = box.current;
    if (!el || effectiveWidth <= 0) return;
    let cancelled = false;
    loadStaffRenderer()
      .then(({ renderStaff }) => {
        if (cancelled) return;
        // Drawing again empties the box, which would scroll it back to the start.
        const { scrollLeft } = el;
        const layout = renderStaff(
          el,
          {
            clef,
            keySignature,
            columns,
            rhythm,
            width: effectiveWidth,
            ...(lines ? { lines } : {}),
            ...(barsPerSystem ? { barsPerSystem } : {}),
          },
          readColours(el),
        );
        const svg = el.querySelector('svg');
        if (svg && scale < 1) {
          const height = Number(svg.getAttribute('height')) || svg.getBoundingClientRect().height;
          svg.setAttribute('viewBox', `0 0 ${String(effectiveWidth)} ${String(height)}`);
          for (const [name, size] of [
            ['width', effectiveWidth * scale],
            ['height', height * scale],
          ] as const) {
            svg.setAttribute(name, String(size));
            svg.style[name] = `${String(size)}px`;
          }
        }
        el.scrollLeft = scrollLeft;
        onLayoutRef.current?.(layout);
      })
      .catch((e: unknown) => {
        console.error('Staff rendering failed', e);
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [clef, keySignature, columns, lines, barsPerSystem, rhythm, effectiveWidth, scale, theme]);

  const notes = describeStaff({ clef, keySignature, columns, rhythm, ...(lines ? { lines } : {}) });
  // A label that is a sentence (a lesson caption) already ends in a full stop.
  const description = label ? `${label}${/[.!?]$/.test(label) ? '' : '.'} ${notes}` : notes;
  return (
    <figure className={styles.staff} role="img" aria-label={description}>
      <div
        ref={box}
        className={styles.canvas}
        aria-hidden="true"
        style={{
          minHeight: lines
            ? linesHeight(lines.length, systemCount(lines, barsPerSystem)) * scale
            : rhythm?.rhythmOnly
              ? MIN_HEIGHT.rhythm
              : clef === 'grand'
                ? MIN_HEIGHT.grand
                : MIN_HEIGHT.single,
        }}
      />
      {error ? (
        <figcaption className={styles.error}>The staff couldn't be drawn. {description}</figcaption>
      ) : null}
    </figure>
  );
}
