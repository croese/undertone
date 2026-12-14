import { hitTest, keyToAction } from './entryInput';
import type { StaffLayout } from '../Staff/types';

const key = (
  k: string,
  mods: Partial<Record<'shiftKey' | 'altKey' | 'metaKey' | 'ctrlKey', boolean>> = {},
) =>
  keyToAction({ key: k, shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, ...mods });

describe('StaffEntry keys', () => {
  it('maps note, movement and accidental keys', () => {
    expect(key('c')).toEqual({ type: 'addLetter', letter: 'C' });
    expect(key('G')).toEqual({ type: 'addLetter', letter: 'G' });
    expect(key('ArrowUp')).toEqual({ type: 'moveStep', delta: 1 });
    expect(key('ArrowDown', { shiftKey: true })).toEqual({ type: 'moveOctave', delta: -1 });
    expect(key('ArrowUp', { altKey: true })).toEqual({ type: 'selectNote', delta: 1 });
    expect(key('ArrowLeft')).toEqual({ type: 'selectColumn', delta: -1 });
    expect(key('ArrowRight')).toEqual({ type: 'selectColumn', delta: 1 });
    for (const k of ['#', '=', '+']) expect(key(k)).toEqual({ type: 'accidental', change: 1 });
    for (const k of ['-', '_']) expect(key(k)).toEqual({ type: 'accidental', change: -1 });
    expect(key('n')).toEqual({ type: 'natural' });
    expect(key('R')).toEqual({ type: 'respell' });
    expect(key(' ')).toEqual({ type: 'newColumn' });
    expect(key('Backspace')).toEqual({ type: 'deleteSelected' });
    expect(key('Delete')).toEqual({ type: 'deleteSelected' });
  });

  it('maps undo/redo and leaves other keys alone', () => {
    expect(key('z', { metaKey: true })).toEqual({ type: 'undo' });
    expect(key('z', { ctrlKey: true, shiftKey: true })).toEqual({ type: 'redo' });
    expect(key('y', { ctrlKey: true })).toEqual({ type: 'redo' });
    expect(key('c', { metaKey: true })).toBeNull();
    expect(key('c', { altKey: true })).toBeNull();
    expect(key('Tab')).toBeNull();
    expect(key('h')).toBeNull();
  });
});

describe('StaffEntry hit testing', () => {
  const layout: StaffLayout = {
    staves: [
      { clef: 'treble', middleY: 50, lineSpacing: 10, noteStartX: 80, endX: 400 },
      { clef: 'bass', middleY: 140, lineSpacing: 10, noteStartX: 80, endX: 400 },
    ],
    columnX: [100, 160, 220],
    height: 250,
  };

  it('finds the staff, line/space and column under the pointer', () => {
    expect(hitTest(layout, 158, 50, 2)).toEqual({ clefIndex: 0, position: 0, column: 1 });
    expect(hitTest(layout, 100, 30, 2)).toEqual({ clefIndex: 0, position: 4, column: 0 });
    expect(hitTest(layout, 225, 145, 2)).toEqual({ clefIndex: 1, position: -1, column: 2 });
    // A column past the written ones is clamped to "the next new column".
    expect(hitTest(layout, 225, 145, 1)).toEqual({ clefIndex: 1, position: -1, column: 1 });
  });

  it('handles an empty layout', () => {
    expect(hitTest({ staves: [], columnX: [], height: 0 }, 0, 0, 0)).toBeNull();
    expect(hitTest({ ...layout, columnX: [] }, 10, 50, 0)).toEqual({
      clefIndex: 0,
      position: 0,
      column: 0,
    });
  });
});

describe('rhythm keys (M5b)', () => {
  const press = (key: string) => ({
    key,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    ctrlKey: false,
  });
  it('maps number keys to note values and . 0 T U to dot, rest, tie and tuplet', () => {
    expect(keyToAction(press('5'), { rhythm: true })).toEqual({ type: 'duration', value: 'q' });
    expect(keyToAction(press('3'), { rhythm: true })).toEqual({ type: 'duration', value: '16' });
    expect(keyToAction(press('7'), { rhythm: true })).toEqual({ type: 'duration', value: 'w' });
    expect(keyToAction(press('.'), { rhythm: true })).toEqual({ type: 'dot' });
    expect(keyToAction(press('0'), { rhythm: true })).toEqual({ type: 'rest' });
    expect(keyToAction(press('T'), { rhythm: true })).toEqual({ type: 'tie' });
    expect(keyToAction(press('u'), { rhythm: true })).toEqual({ type: 'tuplet' });
  });

  it('lets them through without rhythm', () => {
    expect(keyToAction(press('5'))).toBeNull();
    expect(keyToAction(press('t'))).toBeNull();
  });
});
