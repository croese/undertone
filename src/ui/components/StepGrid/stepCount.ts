export const SUBDIVISIONS = ['', 'e', '&', 'a'];

/** A step's count, as said: 1, e, &, a, 2, … (with the bar in a two-bar pattern). */
export function stepCount(step: number, steps: number): string {
  const beat = Math.floor((step % 16) / 4) + 1;
  const sub = SUBDIVISIONS[step % 4] ?? '';
  const bar = steps > 16 ? `bar ${String(Math.floor(step / 16) + 1)}, ` : '';
  return `${bar}${sub ? `${sub} of ${String(beat)}` : `beat ${String(beat)}`}`;
}
