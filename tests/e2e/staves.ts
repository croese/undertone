/** Measures drawn staves in the browser, where the real music font is: jsdom has no text metrics. */
import type { Page } from '@playwright/test';

/**
 * Every notehead and accidental that isn't between its staff's clef and the end of its lines (M9c: a cluster ran off),
 * as "which staff: how far out". Waits for the font first.
 */
export async function notesOutsideStaves(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  return page.locator('main').evaluate((main) =>
    [...main.querySelectorAll('svg:has(.vf-stave)')].flatMap((svg) => {
      const staves = [...svg.querySelectorAll('.vf-stave')].map((s) => s.getBoundingClientRect());
      const right = Math.max(...staves.map((r) => r.right));
      const left = Math.min(...staves.map((r) => r.left));
      const name = svg.closest('[aria-label]')?.getAttribute('aria-label') ?? '?';
      return [...svg.querySelectorAll('.vf-notehead, .vf-accidental')].flatMap((n) => {
        const r = n.getBoundingClientRect();
        const out = Math.max(r.right - right, left - r.left);
        return out > 0.5 ? [`${name}: ${out.toFixed(1)} px`] : [];
      });
    }),
  );
}
