/**
 * Writes Standard MIDI Files (.mid) for "export to a DAW" (PLAN §9 M3, DECISIONS.md "M3b decisions").
 *
 * Only what the app needs: one track (format 0) with a name, a tempo, a 4/4 time signature and notes on
 * one channel. Times come in seconds (how the app plays things) and are converted to ticks at the
 * file's tempo, so a DAW at the same tempo lines the notes up with its bars.
 *
 * File layout (the MIDI 1.0 spec, "Standard MIDI Files"): a header chunk `MThd` (format, track count,
 * ticks per quarter note) and a track chunk `MTrk`: a list of events, each preceded by a delta time (ticks
 * since the previous event) written as a variable-length quantity (7 bits per byte, high bit = "more
 * bytes follow").
 *
 * Pure (no browser APIs): `ui/components/MidiExport` turns the bytes into a download or a drag.
 */

export interface MidiFileNote {
  midi: number;
  /** Seconds from the start. */
  start: number;
  /** Seconds. */
  duration: number;
  /** 1–127 (default 90). */
  velocity?: number;
  /** 1–16, for this note only (M8c: drums on 10); otherwise the file's channel. */
  channel?: number;
}

export interface MidiFileOptions {
  /** Track name, shown by DAWs. */
  name?: string;
  /** Default 120. */
  bpm?: number;
  /** MIDI channel 1–16 (default 1). */
  channel?: number;
}

/** Ticks per quarter note. 480 is common and fine enough for played (unquantised) takes. */
export const PPQ = 480;
export const DEFAULT_BPM = 120;

interface TrackEvent {
  tick: number;
  /** Sort order within a tick: meta first, then note-offs, then note-ons. */
  order: number;
  bytes: number[];
}

export function writeMidiFile(
  notes: readonly MidiFileNote[],
  options: MidiFileOptions = {},
): Uint8Array {
  const bpm = options.bpm ?? DEFAULT_BPM;
  const channel = clamp(Math.round(options.channel ?? 1), 1, 16) - 1;
  const ticksPerSecond = (bpm / 60) * PPQ;
  const toTick = (s: number) => Math.max(0, Math.round(s * ticksPerSecond));

  const events: TrackEvent[] = [];
  if (options.name) events.push({ tick: 0, order: 0, bytes: meta(0x03, textBytes(options.name)) });
  const microsPerQuarter = Math.round(60_000_000 / bpm);
  events.push({
    tick: 0,
    order: 0,
    bytes: meta(0x51, [
      (microsPerQuarter >> 16) & 0xff,
      (microsPerQuarter >> 8) & 0xff,
      microsPerQuarter & 0xff,
    ]),
  });
  // 4/4: numerator, denominator as a power of 2, MIDI clocks per click, 32nds per quarter.
  events.push({ tick: 0, order: 0, bytes: meta(0x58, [4, 2, 24, 8]) });

  for (const n of notes) {
    if (!Number.isInteger(n.midi) || n.midi < 0 || n.midi > 127) {
      throw new Error(`Not a MIDI note number: ${String(n.midi)}`);
    }
    const on = toTick(n.start);
    const off = Math.max(on + 1, toTick(n.start + n.duration));
    const velocity = clamp(Math.round(n.velocity ?? 90), 1, 127);
    const ch = n.channel === undefined ? channel : clamp(Math.round(n.channel), 1, 16) - 1;
    events.push({ tick: on, order: 2, bytes: [0x90 | ch, n.midi, velocity] });
    events.push({ tick: off, order: 1, bytes: [0x80 | ch, n.midi, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);

  const track: number[] = [];
  let last = 0;
  for (const e of events) {
    track.push(...varLen(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  track.push(0, ...meta(0x2f, [])); // end of track

  return Uint8Array.from([
    ...ascii('MThd'),
    ...u32(6),
    ...u16(0), // format 0: one track
    ...u16(1),
    ...u16(PPQ),
    ...ascii('MTrk'),
    ...u32(track.length),
    ...track,
  ]);
}

/**
 * Notes for steps played one after another, timed like `AudioService.playSteps`: each step lasts
 * `stepSeconds` (one length, or one per step); an empty step is a rest.
 */
export function stepsToNotes(
  steps: readonly (readonly number[])[],
  stepSeconds: number | readonly number[] = 1,
  start = 0,
): MidiFileNote[] {
  const out: MidiFileNote[] = [];
  let at = start;
  steps.forEach((step, i) => {
    const length =
      typeof stepSeconds === 'number' ? stepSeconds : (stepSeconds[i] ?? stepSeconds.at(-1) ?? 1);
    for (const midi of step) out.push({ midi, start: at, duration: length });
    at += length;
  });
  return out;
}

/** A file name from a title: "Cadence in B♭ major" → "cadence-in-bb-major.mid". */
export function midiFileName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/♯/g, 's')
    .replace(/♭/g, 'b')
    .replace(/𝄪/g, 'x')
    .replace(/𝄫/g, 'bb')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'undertone'}.mid`;
}

function meta(type: number, data: number[]): number[] {
  return [0xff, type, ...varLen(data.length), ...data];
}

/** Variable-length quantity: 7 bits per byte, most significant first, high bit set on all but the last. */
export function varLen(value: number): number[] {
  if (!Number.isInteger(value) || value < 0 || value > 0x0fffffff) {
    throw new Error(`Can't encode ${String(value)} as a MIDI variable-length quantity`);
  }
  const bytes = [value & 0x7f];
  let v = value >>> 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return bytes;
}

function textBytes(s: string): number[] {
  return [...new TextEncoder().encode(s)];
}

function ascii(s: string): number[] {
  return Array.from({ length: s.length }, (_, i) => s.charCodeAt(i));
}

function u16(n: number): number[] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
