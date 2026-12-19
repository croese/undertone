/**
 * Minimalist processes (book ch. 35, M9d): a short pattern repeated while something about it changes by a rule.
 *
 * - `processStages`: the versions an additive process goes through (§35.1): notes added or taken away at the end, every
 *   note lengthened, or the pattern rotated (§35.2).
 * - `phaseSections` and `phaseNotes`: two players on one pattern, one of them getting ahead (§35.2): sliding, as in phase
 *   shifting proper, or jumping a step at a time.
 *
 * A pattern is one note or rest per equal step; times are in steps until `phaseNotes` and `stageNotes` give seconds.
 */
import { mod } from './pitch';
import type { SoundVoice, TimedNote } from './rhythmPlayback';
import type { TimelineSpan } from './timeline';

/** MIDI notes, null for a rest. */
export type Pattern = readonly (number | null)[];

/** The pattern started `k` notes in: abcde from 2 is cdeab. */
export function rotate<T>(pattern: readonly T[], k: number): T[] {
  const at = mod(k, Math.max(1, pattern.length));
  return [...pattern.slice(at), ...pattern.slice(0, at)];
}

/** Whether every rotation is different, so that how far it has shifted has one answer. */
export function rotationsDiffer(pattern: Pattern): boolean {
  return pattern.every((_, k) => k === 0 || rotate(pattern, k).join() !== pattern.join());
}

export const PROCESS_KINDS = ['additive', 'subtractive', 'lengthening', 'rotation'] as const;
export type ProcessKind = (typeof PROCESS_KINDS)[number];

export const PROCESS_NAMES: Record<ProcessKind, string> = {
  additive: 'Adding notes',
  subtractive: 'Taking notes away',
  lengthening: 'Lengthening every note',
  rotation: 'Rotating',
};

/** One version of the pattern. `index` is each note's place in the original. */
export interface Stage {
  notes: { index: number; steps: number }[];
}

/**
 * Every version, in order. Adding starts from the first `from` notes and ends with them all; taking away is the reverse;
 * lengthening gives each note the next of `lengths` steps; rotating starts a note later each time and comes back round.
 */
export function processStages(
  kind: ProcessKind,
  size: number,
  { from = 1, lengths = [1, 2, 3, 4] }: { from?: number; lengths?: readonly number[] } = {},
): Stage[] {
  const all = Array.from({ length: size }, (_, i) => i);
  const plain = (indexes: readonly number[], steps = 1): Stage => ({
    notes: indexes.map((index) => ({ index, steps })),
  });
  const growing = all.slice(from - 1).map((last) => plain(all.slice(0, last + 1)));
  switch (kind) {
    case 'additive':
      return growing;
    case 'subtractive':
      return growing.reverse();
    case 'lengthening':
      return lengths.map((steps) => plain(all, steps));
    case 'rotation':
      return [...all, 0].map((k) => plain(rotate(all, k)));
  }
}

export const stageSteps = (s: Stage) => s.notes.reduce((sum, n) => sum + n.steps, 0);

/** The stages played one after another, `repeats` times each, the first note of every repeat a little louder. */
export function stageNotes(
  pattern: Pattern,
  stages: readonly Stage[],
  { repeats, secondsPerStep }: { repeats: number; secondsPerStep: number },
): { notes: TimedNote[]; spans: TimelineSpan[]; steps: number } {
  const notes: TimedNote[] = [];
  const spans: TimelineSpan[] = [];
  let at = 0;
  stages.forEach((stage, s) => {
    const start = at;
    for (let r = 0; r < repeats; r++)
      stage.notes.forEach((n, i) => {
        const midi = pattern[n.index];
        if (midi !== null && midi !== undefined)
          notes.push({
            midis: [midi],
            start: at * secondsPerStep,
            length: n.steps * secondsPerStep,
            velocity: i === 0 ? 104 : 80,
          });
        at += n.steps;
      });
    spans.push({ start, end: at, label: String(s + 1), detail: `Version ${String(s + 1)}` });
  });
  return { notes, spans, steps: at };
}

/** A stretch of a phase piece: holding `shift` steps ahead, or (`moving`) sliding from there to one more. */
export interface PhaseSection {
  shift: number;
  moving: boolean;
  start: number;
  end: number;
}

/**
 * The whole cycle for a pattern of `size` steps: in unison, then 1 ahead, 2 ahead … and back in unison. Each shift is
 * held for `hold` repeats; `slide` repeats are spent getting to the next (0: it jumps there).
 */
export function phaseSections(
  size: number,
  { hold, slide }: { hold: number; slide: number },
): PhaseSection[] {
  const out: PhaseSection[] = [];
  let at = 0;
  const add = (shift: number, moving: boolean, repeats: number) => {
    out.push({ shift, moving, start: at, end: at + repeats * size });
    at += repeats * size;
  };
  for (let shift = 0; shift <= size; shift++) {
    add(shift, false, hold);
    if (slide > 0 && shift < size) add(shift, true, slide);
  }
  return out;
}

/**
 * How far into the pattern the second player is at a moment in a section, in steps from its start. While sliding they
 * play one step more than the first player in the same time, so they arrive exactly one step further ahead.
 */
export function secondPlayerAt(section: PhaseSection, size: number, step: number): number {
  const t = step - section.start;
  const length = section.end - section.start;
  return mod(section.shift + t + (section.moving ? t / length : 0), size);
}

/** Both players' notes. The second gets `voice`, a different sound, so the two can be told apart. */
export function phaseNotes(
  pattern: Pattern,
  sections: readonly PhaseSection[],
  {
    secondsPerStep,
    voices,
    second = pattern,
  }: {
    secondsPerStep: number;
    voices: readonly [SoundVoice, SoundVoice];
    /** The second player's pattern, when it isn't on the same pitches (a different drum). */
    second?: Pattern;
  },
): TimedNote[] {
  const out: TimedNote[] = [];
  const size = pattern.length;
  const play = (
    midi: number | null | undefined,
    start: number,
    length: number,
    voice: SoundVoice,
  ) => {
    if (midi === null || midi === undefined) return;
    out.push({
      midis: [midi],
      start: start * secondsPerStep,
      length: length * secondsPerStep * 0.95,
      velocity: 84,
      voice,
    });
  };
  for (const s of sections) {
    const steps = s.end - s.start;
    for (let i = 0; i < steps; i++) play(pattern[i % size], s.start + i, 1, voices[0]);
    const played = steps + (s.moving ? 1 : 0);
    const each = steps / played;
    for (let i = 0; i < played; i++)
      play(second[(s.shift + i) % size], s.start + i * each, each, voices[1]);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** "in unison", "3 steps ahead". */
export function shiftText(shift: number, size: number): string {
  const k = mod(shift, size);
  return k === 0 ? 'in unison' : `${String(k)} ${k === 1 ? 'step' : 'steps'} ahead`;
}
