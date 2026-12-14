/**
 * Loads the VexFlow renderer once (a separate chunk); later staffs reuse the module.
 *
 * VexFlow's Bravura entry *starts* loading its music font when imported but doesn't wait for it. A staff
 * drawn before the font is ready is measured with fallback glyph widths, so key-signature accidentals
 * overlap the clef and space unevenly (seen on a cold first load). So the loader resolves only once the
 * fonts are ready. Staff, StaffEntry and KeySignatureEntry all draw through this loader.
 */
type Renderer = typeof import('./renderStaff');

/** The fonts renderStaff uses: Bravura for notation, Academico for text. */
export const STAFF_FONTS = ['30px Bravura', '12px Academico'];
/** Never wait longer than this for a font: draw with what's there rather than not at all. */
export const FONT_TIMEOUT_MS = 3000;

type FontLoader = Pick<FontFaceSet, 'load'>;

/** The page's font set, if the browser has the CSS Font Loading API (jsdom doesn't). */
function documentFonts(): FontLoader | undefined {
  if (typeof document === 'undefined') return undefined;
  return (document as { fonts?: FontLoader }).fonts;
}

/** Resolves once `fonts` have loaded, failed, or the timeout passed. Never rejects. */
export function whenFontsReady(
  fonts: FontLoader | undefined = documentFonts(),
  specs: readonly string[] = STAFF_FONTS,
  timeoutMs = FONT_TIMEOUT_MS,
): Promise<void> {
  if (!fonts) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timer = globalThis.setTimeout(resolve, timeoutMs);
    void Promise.allSettled(specs.map((spec) => fonts.load(spec))).then(() => {
      globalThis.clearTimeout(timer);
      resolve();
    });
  });
}

/** A cached loader: imports the renderer, then waits for its fonts. Exported for tests. */
export function createStaffRendererLoader(
  importRenderer: () => Promise<Renderer>,
  fontsReady: () => Promise<void> = whenFontsReady,
): () => Promise<Renderer> {
  let promise: Promise<Renderer> | null = null;
  return () => {
    promise ??= importRenderer().then(async (renderer) => {
      await fontsReady();
      return renderer;
    });
    return promise;
  };
}

export const loadStaffRenderer = createStaffRendererLoader(() => import('./renderStaff'));
