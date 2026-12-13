/**
 * Test fixtures: every page gets a fake Web MIDI device ("Fake KeyStep") before the app loads, and a
 * `midi` helper to play notes on it. So MIDI paths are tested without hardware (PLAN §10a).
 */
import { test as base, type Page } from '@playwright/test';

declare global {
  interface Window {
    __fakeMidi?: { send: (bytes: number[]) => void };
  }
}

/** Runs in the browser before any page script (serialized by Playwright: no outside references). */
function installFakeMidi() {
  const input = {
    id: 'fake-keystep',
    name: 'Fake KeyStep',
    manufacturer: 'Playwright',
    type: 'input',
    state: 'connected',
    connection: 'open',
    onmidimessage: null as ((e: { data: Uint8Array; timeStamp: number }) => void) | null,
  };
  const access = {
    inputs: new Map([[input.id, input]]),
    outputs: new Map(),
    onstatechange: null,
    sysexEnabled: false,
  };
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value: () => Promise.resolve(access),
  });
  window.__fakeMidi = {
    send: (bytes) => {
      input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: performance.now() });
    },
  };
}

export class FakeMidi {
  constructor(private readonly page: Page) {}

  async send(bytes: number[]): Promise<void> {
    await this.page.evaluate((b) => {
      window.__fakeMidi?.send(b);
    }, bytes);
  }

  /** Press and release one key. */
  async tap(note: number): Promise<void> {
    await this.send([0x90, note, 100]);
    await this.send([0x80, note, 0]);
  }

  /** Hold several keys together, then let go (a chord). */
  async chord(notes: number[]): Promise<void> {
    for (const n of notes) await this.send([0x90, n, 100]);
    for (const n of notes) await this.send([0x80, n, 0]);
  }
}

// The second argument is Playwright's "use" callback; named `provide` so React's hooks lint doesn't mistake it.
export const test = base.extend<{ midi: FakeMidi }>({
  page: async ({ page }, provide) => {
    await page.addInitScript(installFakeMidi);
    await provide(page);
  },
  midi: async ({ page }, provide) => {
    await provide(new FakeMidi(page));
  },
});

export { expect } from '@playwright/test';
