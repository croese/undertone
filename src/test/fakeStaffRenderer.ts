/**
 * Stand-in for the VexFlow renderer in tests (jsdom can't lay out music fonts). Draws an empty <svg>,
 * remembers the last model per container, and reports a fixed layout so click-to-enter can be tested:
 * staves have their middle line at y = 50 (and 140 for the bass of a grand staff), lines 10 px apart,
 * and columns at x = 100, 160, 220 …
 */
import type { StaffLayout, StaffModel } from '../ui/components/Staff/types';

export const renderedModels = new WeakMap<HTMLElement, StaffModel>();

export function fakeLayout(model: StaffModel): StaffLayout {
  const clefs = model.clef === 'grand' ? (['treble', 'bass'] as const) : ([model.clef] as const);
  return {
    staves: clefs.map((clef, i) => ({
      clef,
      middleY: 50 + i * 90,
      lineSpacing: 10,
      noteStartX: 80,
      endX: model.width,
    })),
    columnX: model.columns.map((_, i) => 100 + i * 60),
    height: 100 + clefs.length * 90,
  };
}

export function renderStaff(container: HTMLElement, model: StaffModel): StaffLayout {
  // Like VexFlow's, the svg ignores the pointer: clicks land on the container.
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('pointer-events', 'none');
  container.replaceChildren(svg);
  renderedModels.set(container, model);
  return fakeLayout(model);
}
