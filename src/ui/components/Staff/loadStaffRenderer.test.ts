// The test setup replaces this module with a fake renderer; these tests need the real one.
const { createStaffRendererLoader, whenFontsReady, STAFF_FONTS } =
  await vi.importActual<typeof import('./loadStaffRenderer')>('./loadStaffRenderer');

type Renderer = typeof import('./renderStaff');
const fakeRenderer = { renderStaff: vi.fn() } as unknown as Renderer;

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Flush pending promise callbacks. */
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

describe('loadStaffRenderer', () => {
  it('resolves only after the music font has loaded (no first render with fallback metrics)', async () => {
    const font = deferred();
    const load = createStaffRendererLoader(
      () => Promise.resolve(fakeRenderer),
      () => font.promise,
    );
    let ready = false;
    void load().then(() => {
      ready = true;
    });
    await settle();
    expect(ready).toBe(false);
    font.resolve();
    await settle();
    expect(ready).toBe(true);
  });

  it('imports and waits once, for every staff', async () => {
    const importer = vi.fn(() => Promise.resolve(fakeRenderer));
    const fonts = vi.fn(() => Promise.resolve());
    const load = createStaffRendererLoader(importer, fonts);
    const [a, b] = await Promise.all([load(), load()]);
    expect(a).toBe(fakeRenderer);
    expect(b).toBe(fakeRenderer);
    expect(importer).toHaveBeenCalledTimes(1);
    expect(fonts).toHaveBeenCalledTimes(1);
  });
});

describe('whenFontsReady', () => {
  it('asks the document for Bravura and the text font', async () => {
    const load = vi.fn<(spec: string) => Promise<FontFace[]>>(() => Promise.resolve([]));
    await whenFontsReady({ load });
    expect(load.mock.calls.map(([spec]) => spec)).toEqual(STAFF_FONTS);
    expect(STAFF_FONTS.some((s) => s.includes('Bravura'))).toBe(true);
  });

  it('still resolves if a font fails, or never loads (after the timeout)', async () => {
    await expect(
      whenFontsReady({ load: () => Promise.reject(new Error('offline')) }),
    ).resolves.toBeUndefined();

    vi.useFakeTimers();
    try {
      let done = false;
      void whenFontsReady(
        { load: () => new Promise<FontFace[]>(() => undefined) },
        ['x'],
        500,
      ).then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(499);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('resolves straight away without a font API (old browsers, jsdom)', async () => {
    await expect(whenFontsReady(undefined)).resolves.toBeUndefined();
  });
});
