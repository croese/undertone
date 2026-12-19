/**
 * A press on a staff you write on: at once with a mouse or pen. A finger may be about to scroll the staff or the page, so
 * a touch counts only once it's a click, which a browser doesn't send after scrolling.
 */
import { type MouseEvent, type PointerEvent, useRef } from 'react';

export function usePress(onPress: (e: MouseEvent<HTMLDivElement>) => void) {
  const touch = useRef(false);
  return {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      touch.current = e.pointerType === 'touch';
      if (!touch.current) onPress(e);
    },
    onClick: (e: MouseEvent<HTMLDivElement>) => {
      if (!touch.current) return;
      touch.current = false;
      onPress(e);
    },
  };
}
