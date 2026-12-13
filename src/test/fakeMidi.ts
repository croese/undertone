/**
 * A fake Web MIDI implementation for tests (no hardware needed). Mirrors the parts of the API
 * MidiService uses: requestMIDIAccess, MIDIAccess.inputs/outputs + onstatechange,
 * MIDIInput.onmidimessage, MIDIOutput.send.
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

/** An output that records what was sent to it. */
export class FakeMidiOutput {
  state: 'connected' | 'disconnected' = 'connected';
  readonly sent: number[][] = [];
  /** A loopback (like the macOS IAC Driver): everything sent comes straight back on this input. */
  loopTo: FakeMidiInput | null = null;
  constructor(
    public id: string,
    public name: string,
    public manufacturer = 'Fake',
  ) {}

  send(data: number[]): void {
    this.sent.push([...data]);
    this.loopTo?.send(data);
  }
}

/** A virtual port both ways, like "IAC Driver Bus 1": an output whose sends arrive on the input. */
export function fakeLoopbackPort(id: string, name: string, manufacturer = 'Apple Inc.') {
  const input = new FakeMidiInput(`${id}-in`, name, manufacturer);
  const output = new FakeMidiOutput(`${id}-out`, name, manufacturer);
  output.loopTo = input;
  return { input, output };
}

export class FakeMidiAccess {
  inputs = new Map<string, FakeMidiInput>();
  outputs = new Map<string, FakeMidiOutput>();
  onstatechange: ((e: Event) => void) | null = null;
  sysexEnabled = false;

  plug(input: FakeMidiInput): void {
    input.state = 'connected';
    this.inputs.set(input.id, input);
    this.onstatechange?.(new Event('statechange'));
  }

  unplug(id: string): void {
    const port = this.inputs.get(id) ?? this.outputs.get(id);
    if (!port) return;
    port.state = 'disconnected';
    this.onstatechange?.(new Event('statechange'));
  }

  plugOutput(output: FakeMidiOutput): void {
    output.state = 'connected';
    this.outputs.set(output.id, output);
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
