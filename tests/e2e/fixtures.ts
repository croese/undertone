/**
 * Test fixtures: every page gets a fake Web MIDI device ("Fake KeyStep"), a fake output ("Fake Synth",
 * which records what it's sent) before the app loads, and a `midi` helper to play notes on the input and
 * read the outputs. With `test.use({ loopbackPort: true })` there's also a loopback port ("IAC Driver Bus 1":
 * an output and an input of the same name, where whatever is sent comes back in, like the macOS IAC Driver).
 * So MIDI paths are tested without hardware (PLAN §10a).
 */
import { test as base, type Page } from '@playwright/test';

declare global {
  interface Window {
    __fakeMidi?: { send: (bytes: number[]) => void; sent: number[][]; loopSent: number[][] };
  }
}

/** Runs in the browser before any page script (serialized by Playwright: no outside references). */
function installFakeMidi(withLoopback: boolean) {
  const input = {
    id: 'fake-keystep',
    name: 'Fake KeyStep',
    manufacturer: 'Playwright',
    type: 'input',
    state: 'connected',
    connection: 'open',
    onmidimessage: null as ((e: { data: Uint8Array; timeStamp: number }) => void) | null,
  };
  const sent: number[][] = [];
  const output = {
    id: 'fake-synth',
    name: 'Fake Synth',
    manufacturer: 'Playwright',
    type: 'output',
    state: 'connected',
    connection: 'open',
    send: (data: number[]) => {
      sent.push([...data]);
    },
  };
  const loopIn = {
    id: 'iac-in',
    name: 'IAC Driver Bus 1',
    manufacturer: 'Apple Inc.',
    type: 'input',
    state: 'connected',
    connection: 'open',
    onmidimessage: null as ((e: { data: Uint8Array; timeStamp: number }) => void) | null,
  };
  const loopSent: number[][] = [];
  const loopOut = {
    id: 'iac-out',
    name: 'IAC Driver Bus 1',
    manufacturer: 'Apple Inc.',
    type: 'output',
    state: 'connected',
    connection: 'open',
    send: (data: number[]) => {
      loopSent.push([...data]);
      // Comes straight back in, a moment later, as from any MIDI input.
      setTimeout(() => {
        loopIn.onmidimessage?.({ data: new Uint8Array(data), timeStamp: performance.now() });
      }, 1);
    },
  };
  const access = {
    inputs: new Map<string, typeof input>([[input.id, input]]),
    outputs: new Map<string, typeof output>([[output.id, output]]),
    onstatechange: null,
    sysexEnabled: false,
  };
  if (withLoopback) {
    access.inputs.set(loopIn.id, loopIn);
    access.outputs.set(loopOut.id, loopOut);
  }
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value: () => Promise.resolve(access),
  });
  window.__fakeMidi = {
    send: (bytes) => {
      input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: performance.now() });
    },
    sent,
    loopSent,
  };
}

export class FakeMidi {
  constructor(private readonly page: Page) {}

  async send(bytes: number[]): Promise<void> {
    await this.page.evaluate((b) => {
      window.__fakeMidi?.send(b);
    }, bytes);
  }

  /** Everything the app has sent to the fake output. */
  async sent(): Promise<number[][]> {
    return this.page.evaluate(() => window.__fakeMidi?.sent ?? []);
  }

  /** Everything the app has sent to the loopback port ("IAC Driver Bus 1"). */
  async loopSent(): Promise<number[][]> {
    return this.page.evaluate(() => window.__fakeMidi?.loopSent ?? []);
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
export const test = base.extend<{ midi: FakeMidi; loopbackPort: boolean }>({
  loopbackPort: [false, { option: true }],
  page: async ({ page, loopbackPort }, provide) => {
    await page.addInitScript(installFakeMidi, loopbackPort);
    await provide(page);
  },
  midi: async ({ page }, provide) => {
    await provide(new FakeMidi(page));
  },
});

export { expect } from '@playwright/test';
