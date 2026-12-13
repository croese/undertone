/**
 * A minimal Standard MIDI File reader, for tests only: parses what `io/midi/midiFile.ts` writes back
 * into notes and meta data, so tests check the bytes by meaning rather than by hand-written hex.
 */
export interface ReadNote {
  midi: number;
  channel: number;
  velocity: number;
  startTick: number;
  endTick: number;
}

export interface ReadMidiFile {
  format: number;
  tracks: number;
  ppq: number;
  name?: string;
  microsPerQuarter?: number;
  timeSignature?: number[];
  notes: ReadNote[];
  endTick: number;
}

export function readMidiFile(bytes: Uint8Array): ReadMidiFile {
  let pos = 0;
  const text = (n: number) => {
    const s = String.fromCharCode(...bytes.subarray(pos, pos + n));
    pos += n;
    return s;
  };
  const u16 = () => {
    const v = ((bytes[pos] ?? 0) << 8) | (bytes[pos + 1] ?? 0);
    pos += 2;
    return v;
  };
  const u32 = () => (u16() << 16) + u16();
  const byte = () => {
    const b = bytes[pos++];
    if (b === undefined) throw new Error('Unexpected end of file');
    return b;
  };
  const varLen = () => {
    let v = 0;
    for (;;) {
      const b = byte();
      v = (v << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) return v;
    }
  };

  if (text(4) !== 'MThd') throw new Error('No MThd');
  if (u32() !== 6) throw new Error('Bad header length');
  const out: ReadMidiFile = { format: u16(), tracks: u16(), ppq: u16(), notes: [], endTick: 0 };
  if (text(4) !== 'MTrk') throw new Error('No MTrk');
  const end = pos + 4 + u32();
  let tick = 0;
  const open = new Map<string, ReadNote>();
  while (pos < end) {
    tick += varLen();
    const status = byte();
    if (status === 0xff) {
      const type = byte();
      const data = bytes.subarray(pos + 1, pos + 1 + (bytes[pos] ?? 0));
      pos += 1 + data.length;
      if (type === 0x03) out.name = new TextDecoder().decode(data);
      if (type === 0x51)
        out.microsPerQuarter = ((data[0] ?? 0) << 16) | ((data[1] ?? 0) << 8) | (data[2] ?? 0);
      if (type === 0x58) out.timeSignature = [...data];
      if (type === 0x2f) out.endTick = tick;
      continue;
    }
    const kind = status & 0xf0;
    const channel = (status & 0x0f) + 1;
    const midi = byte();
    const velocity = byte();
    const key = `${String(channel)}/${String(midi)}`;
    if (kind === 0x90 && velocity > 0) {
      if (open.has(key)) throw new Error(`Note ${key} started twice`);
      const note = { midi, channel, velocity, startTick: tick, endTick: -1 };
      open.set(key, note);
      out.notes.push(note);
    } else if (kind === 0x80 || kind === 0x90) {
      const note = open.get(key);
      if (!note) throw new Error(`Note ${key} ended without starting`);
      note.endTick = tick;
      open.delete(key);
    } else {
      throw new Error(`Unexpected status byte ${status.toString(16)}`);
    }
  }
  if (open.size > 0) throw new Error('Notes left open at the end of the track');
  return out;
}
