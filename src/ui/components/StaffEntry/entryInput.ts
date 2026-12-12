/** Turns StaffEntry's key presses and clicks into entryModel actions. Pure, so it's tested directly. */
import type { Letter } from '../../../engine/pitch';
import type { StaffLayout } from '../Staff/types';
import type { EntryAction } from './entryModel';

const LETTERS = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g']);

/** Map a key press to an action, or null to let the key through. */
export function keyToAction(
  e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'metaKey' | 'ctrlKey'>,
): EntryAction | null {
  const k = e.key;
  if (e.metaKey || e.ctrlKey) {
    if (k.toLowerCase() === 'z') return { type: e.shiftKey ? 'redo' : 'undo' };
    if (k.toLowerCase() === 'y') return { type: 'redo' };
    return null;
  }
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    const delta = k === 'ArrowUp' ? 1 : -1;
    if (e.altKey) return { type: 'selectNote', delta };
    return e.shiftKey ? { type: 'moveOctave', delta } : { type: 'moveStep', delta };
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight')
    return { type: 'selectColumn', delta: k === 'ArrowLeft' ? -1 : 1 };
  if (e.altKey) return null;
  if (LETTERS.has(k.toLowerCase())) return { type: 'addLetter', letter: k.toUpperCase() as Letter };
  switch (k) {
    case '#':
    case '=':
    case '+':
      return { type: 'accidental', change: 1 };
    case '-':
    case '_':
      return { type: 'accidental', change: -1 };
    case 'n':
    case 'N':
      return { type: 'natural' };
    case 'r':
    case 'R':
      return { type: 'respell' };
    case ' ':
      return { type: 'newColumn' };
    case 'Backspace':
    case 'Delete':
      return { type: 'deleteSelected' };
    default:
      return null;
  }
}

/** Which staff and line/space a point falls on, and which column (or a new one at the end). */
export function hitTest(
  layout: StaffLayout,
  x: number,
  y: number,
  columnCount: number,
): { clefIndex: number; position: number; column: number } | null {
  if (layout.staves.length === 0) return null;
  let clefIndex = 0;
  layout.staves.forEach((s, index) => {
    const best = layout.staves[clefIndex];
    if (best && Math.abs(s.middleY - y) < Math.abs(best.middleY - y)) clefIndex = index;
  });
  const stave = layout.staves[clefIndex];
  if (!stave) return null;
  const position = Math.round((stave.middleY - y) / (stave.lineSpacing / 2));
  let column = 0;
  layout.columnX.forEach((cx, index) => {
    if (Math.abs(cx - x) < Math.abs((layout.columnX[column] ?? Infinity) - x)) column = index;
  });
  return { clefIndex, position, column: Math.min(column, columnCount) };
}
