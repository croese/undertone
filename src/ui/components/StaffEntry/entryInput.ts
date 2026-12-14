/** Turns StaffEntry's key presses and clicks into entryModel actions. Pure, so it's tested directly. */
import type { Letter } from '../../../engine/pitch';
import type { NoteValue } from '../../../engine/rhythm';
import type { StaffLayout } from '../Staff/types';
import type { EntryAction } from './entryModel';

const LETTERS = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g']);

/** Number keys for note values, as in MuseScore (M5b): 5 a quarter, 4 an eighth, 6 a half… */
export const VALUE_KEYS: Readonly<Record<string, NoteValue>> = {
  '2': '32',
  '3': '16',
  '4': '8',
  '5': 'q',
  '6': 'h',
  '7': 'w',
};

/** Map a key press to an action, or null to let the key through. `rhythm`: the rhythm keys work too. */
export function keyToAction(
  e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'metaKey' | 'ctrlKey'>,
  { rhythm = false }: { rhythm?: boolean } = {},
): EntryAction | null {
  const k = e.key;
  if (rhythm && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const value = VALUE_KEYS[k];
    if (value) return { type: 'duration', value };
    if (k === '.') return { type: 'dot' };
    if (k === '0') return { type: 'rest' };
    if (k === 't' || k === 'T') return { type: 'tie' };
    if (k === 'u' || k === 'U') return { type: 'tuplet' };
  }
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
