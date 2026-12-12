/**
 * A fake Web MIDI implementation for tests (no hardware needed). Mirrors the parts of the API
 * MidiService uses: requestMIDIAccess, MIDIAccess.inputs + onstatechange, MIDIInput.onmidimessage.
 */

export class FakeMidiInput {
  onmidimessage: ((e: MIDIMessageEvent) => void) | null = null;
  state: 'connected' | 'disconnected' = 'connected';
  constructor(
    public id: string,
    public name: string,
    public manufacturer = 'Fake',
  ) {}

  /** Simulate the device sending bytes, e.g. [0x90, 60, 100] = note on C4. */
  send(bytes: number[], timeStamp = 0): void {
    this.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp } as unknown as MIDIMessageEvent);
  }

  noteOn(note: number, velocity = 100, channel = 0) {
    this.send([0x90 | channel, note, velocity]);
  }

  noteOff(note: number, channel = 0) {
    this.send([0x80 | channel, note, 0]);
  }

  sustain(down: boolean) {
    this.send([0xb0, 64, down ? 127 : 0]);
  }
}

export class FakeMidiAccess {
  inputs = new Map<string, FakeMidiInput>();
  outputs = new Map<string, unknown>();
  onstatechange: ((e: Event) => void) | null = null;
  sysexEnabled = false;

  plug(input: FakeMidiInput): void {
    input.state = 'connected';
    this.inputs.set(input.id, input);
    this.onstatechange?.(new Event('statechange'));
  }

  unplug(id: string): void {
    const input = this.inputs.get(id);
    if (!input) return;
    input.state = 'disconnected';
    this.onstatechange?.(new Event('statechange'));
  }
}

export function fakeNavigator(access: FakeMidiAccess | 'deny') {
  return {
    requestMIDIAccess: () =>
      access === 'deny'
        ? Promise.reject(new DOMException('denied', 'SecurityError'))
        : Promise.resolve(access as unknown as MIDIAccess),
  };
}
