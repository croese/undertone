/**
 * Melodic alterations (book ch. 11, M8a; DECISIONS "M8a decisions"), with `engine/motive.ts` as the judge:
 * - read:  a motive and a later version of it on two staves → how is it altered?
 * - hear:  the same, played one after the other.
 * - write: a motive → write its inversion, retrograde, augmentation or diminution (the melody entry), from the
 *          note given, at any octave.
 *
 * The motives are Undertone's own (`content/motives.ts`), moved to another key of their mode with
 * `maxKeyAccidentals`. A later version is often moved along the scale as well, as in real music; a variant
 * that reads as more than one alteration (a palindrome is its own retrograde) is thrown away.
 */
import { z } from 'zod';
import { keyFromSignature, type KeyContext, signatureCount } from '../../engine/key';
import {
  formatMelody,
  type MelodyNote,
  melodyClef,
  melodySound,
  melodyStaffLine,
  melodyTicks,
  moveToKey,
  parseMelody,
} from '../../engine/melody';
import {
  ALTERATION_NAMES,
  ALTERATIONS,
  type Alteration,
  alter,
  changeInterval,
  changeRhythm,
  EXACT_ALTERATIONS,
  type ExactAlteration,
  exactReadings,
  extend,
  ornament,
  transposeSteps,
} from '../../engine/motive';
import { formatPitch, type Pitch, pitchToMidi, samePitch, samePitchName } from '../../engine/pitch';
import { WHOLE } from '../../engine/rhythm';
import type { CpMark } from '../../engine/counterpoint';
import { pick, randomInt, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  Notation,
  Question,
  TimedSound,
} from '../framework/types';
import { motive, MOTIVES, type Motive } from '../motives';
import { parseWith } from './shared';

const motiveParamsSchema = z.strictObject({
  alterations: z
    .array(z.enum(ALTERATIONS))
    .min(2)
    .default([...ALTERATIONS]),
  /** Motive ids from `content/motives.ts`; all by default. */
  motives: z.array(z.string()).min(1).optional(),
  maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
});

export interface MotiveParams {
  alterations: Alteration[];
  motives: string[];
  maxKeyAccidentals: number;
}

export interface MotiveData {
  motive: string;
  /** The key it was moved to (+ sharps, − flats); absent: its own. */
  signature?: number;
  alteration: Alteration;
  /** Read and hear: the later version, as melody text. */
  variant: string;
}

const QUARTER_SECONDS = 0.5;
const LOW = 52; // E3
const HIGH = 84; // C6

/** Why a version is the alteration it is (also the motive widget's text). */
export const EXPLAIN: Record<Alteration, string> = {
  transposed:
    'Every step and every note value is the same, only higher or lower: a sequence, which the book doesn’t count as an alteration.',
  inversion:
    'It goes down where the motive goes up, step for step, in the same rhythm: an inversion.',
  retrograde: 'The notes come in reverse order, each with its own value: a retrograde.',
  augmentation: 'The same notes, every value doubled: an augmentation.',
  diminution: 'The same notes, every value halved: a diminution.',
  intervallic:
    'The rhythm is the same and most of the notes too, but one note moves, so the intervals around it change: an intervallic change.',
  rhythmic: 'The pitches are the same, but some note values change: a rhythmic change.',
  ornamentation: 'A note is split in two and a passing or neighbour tone is put in: ornamentation.',
  extension: 'The whole motive is there, with notes added at the end: an extension.',
};

/** The motive, moved to `signature` if given. */
function motiveIn(d: Pick<MotiveData, 'motive' | 'signature'>): Motive {
  const m = motive(d.motive);
  if (!m) throw new Error(`Unknown motive "${d.motive}"`);
  if (d.signature === undefined || d.signature === signatureCount(m.key)) return m;
  const k = keyFromSignature(d.signature, m.key.mode);
  return { ...m, key: k, notes: moveToKey(m.notes, m.key, k) };
}

const inRange = (notes: readonly MelodyNote[]) =>
  notes.every((n) => !n.pitch || (pitchToMidi(n.pitch) >= LOW && pitchToMidi(n.pitch) <= HIGH));

/** A later version of `m` altered as `how`, or null if this try didn't work out. */
function variantOf(rng: Rng, m: Motive, how: Alteration): MelodyNote[] | null {
  const k = m.key;
  const shift = () => pick(rng, [0, 0, 1, -1, 2, -2, 3, -3, 4]);
  const sounding = m.notes.flatMap((n, i) => (n.pitch ? [i] : []));
  let v: MelodyNote[] | null;
  try {
    switch (how) {
      case 'transposed':
        v = transposeSteps(m.notes, k, pick(rng, [1, -1, 2, -2, 3, -3, 4, -4]));
        break;
      case 'inversion':
      case 'retrograde':
      case 'augmentation':
      case 'diminution':
        v = transposeSteps(alter(m.notes, k, how), k, shift());
        break;
      case 'intervallic': {
        const i = pick(rng, sounding.slice(1));
        v = changeInterval(m.notes, k, i, pick(rng, [1, -1, 2, -2]));
        break;
      }
      case 'rhythmic':
        v = changeRhythm(m.notes, randomInt(rng, m.notes.length - 1));
        break;
      case 'ornamentation':
        v = ornament(m.notes, k, randomInt(rng, m.notes.length - 1));
        break;
      case 'extension':
        v = extend(m.notes, k, 1 + randomInt(rng, 3));
        break;
    }
  } catch {
    // A value that can't be doubled or halved.
    return null;
  }
  if (!v || !inRange(v)) return null;
  // It must read as this alteration only.
  const readings = exactReadings(m.notes, v, k);
  const exact = how === 'transposed' || (EXACT_ALTERATIONS as readonly string[]).includes(how);
  if (exact ? readings.length !== 1 || readings[0] !== how : readings.length > 0) return null;
  // Its staff can't draw a 32nd.
  if (v.some((n) => n.duration.value === '32')) return null;
  return v;
}

/** The answer to a write question: the motive altered, from its first note (retrograde: its last). */
function expected(m: Motive, how: ExactAlteration): MelodyNote[] {
  return alter(m.notes, m.key, how);
}

function lines(
  m: Motive,
  later: readonly MelodyNote[],
  name: string,
  marks: (CpMark | undefined)[] = [],
) {
  // One clef for both, so the two versions are easy to compare.
  const clef = melodyClef([...m.notes, ...later]);
  return [melodyStaffLine('Motive', clef, m.notes), melodyStaffLine(name, clef, later, marks)];
}

const notation = (k: KeyContext, ls: Notation['lines']): Notation => ({
  clef: 'treble',
  keySignature: k,
  columns: [],
  ...(ls ? { lines: ls } : {}),
});

function bothSound(m: Motive, later: readonly MelodyNote[]): TimedSound {
  const gap = (melodyTicks(m.notes) / (WHOLE / 4)) * QUARTER_SECONDS + 2 * QUARTER_SECONDS;
  return {
    notes: [...melodySound(m.notes, QUARTER_SECONDS), ...melodySound(later, QUARTER_SECONDS, gap)],
  };
}

function generate(rng: Rng, params: MotiveParams, mode: Mode): Question<MotiveData> {
  const writable = params.alterations.filter((a): a is ExactAlteration =>
    (EXACT_ALTERATIONS as readonly string[]).includes(a),
  );
  const asked =
    mode === 'write'
      ? writable.length > 0
        ? writable
        : [...EXACT_ALTERATIONS]
      : params.alterations;
  for (let attempt = 0; attempt < 200; attempt++) {
    const base = motive(pick(rng, params.motives));
    if (!base) continue;
    const own = signatureCount(base.key);
    const signature =
      params.maxKeyAccidentals > 0
        ? randomInt(rng, 2 * params.maxKeyAccidentals + 1) - params.maxKeyAccidentals
        : own;
    const data0 = { motive: base.id, ...(signature !== own ? { signature } : {}) };
    const m = motiveIn(data0);
    if (!inRange(m.notes) || m.notes.some((n) => n.pitch && Math.abs(n.pitch.accidental) > 1))
      continue;
    const how = pick(rng, asked);
    if (mode === 'write') {
      let answer: MelodyNote[];
      try {
        answer = expected(m, how as ExactAlteration);
      } catch {
        continue;
      }
      if (answer.some((n) => n.duration.value === '32') || !inRange(answer)) continue;
      return question({ ...data0, alteration: how, variant: formatMelody(answer) }, mode, params);
    }
    const v = variantOf(rng, m, how);
    if (!v) continue;
    return question({ ...data0, alteration: how, variant: formatMelody(v) }, mode, params);
  }
  throw new Error(`Couldn't alter a motive: ${asked.join(', ')}`);
}

function question(data: MotiveData, mode: Mode, params: MotiveParams): Question<MotiveData> {
  const m = motiveIn(data);
  const v = parseMelody(data.variant);
  const id = `motive-${data.motive}-${String(data.signature ?? '')}-${data.alteration}-${data.variant}-${mode}`;
  const base = { id, generator: motiveGenerator.id, mode, data };
  if (mode === 'write') {
    const how = data.alteration as ExactAlteration;
    const start = v.find((n) => n.pitch)?.pitch as Pitch;
    return {
      ...base,
      prompt: {
        text: `A motive in ${m.label}. Write its ${ALTERATION_NAMES[how].toLowerCase()}, starting on ${formatPitch(start)}${how === 'inversion' ? ' (a tonal inversion: along the scale)' : ''}. Any octave will do.`,
        staff: notation(m.key, [melodyStaffLine('Motive', melodyClef(m.notes), m.notes)]),
        timed: { notes: melodySound(m.notes, QUARTER_SECONDS) },
      },
      input: {
        kind: 'melody',
        clef: melodyClef(v),
        keySignature: m.key,
        timeSignature: { beats: 4, unit: 4 },
        bars: Math.max(1, Math.ceil(melodyTicks(v) / WHOLE)),
        given: [],
        givenRhythm: [],
      },
    };
  }
  const options = ALTERATIONS.filter(
    (a) => params.alterations.includes(a) || a === data.alteration,
  ).map((a) => ({ id: a, label: ALTERATION_NAMES[a] }));
  return {
    ...base,
    prompt: {
      text:
        mode === 'hear'
          ? `A motive in ${m.label}, then a later version of it. How is it altered?`
          : `A motive in ${m.label}, and a later version of it. How is it altered?`,
      ...(mode === 'read' ? { staff: notation(m.key, lines(m, v, 'Later')) } : {}),
      timed: bothSound(m, v),
    },
    input: { kind: 'choice', options },
  };
}

function checkChoice(q: Question<MotiveData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Alterations don't take ${answer.kind} here`);
  const d = q.data;
  const m = motiveIn(d);
  const v = parseMelody(d.variant);
  const correct = answer.id === d.alteration;
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${EXPLAIN[d.alteration]}`,
      answer: notation(m.key, lines(m, v, ALTERATION_NAMES[d.alteration])),
      audio: [],
      timed: bothSound(m, v),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: 'motive',
            expected: ALTERATION_NAMES[d.alteration],
            given: ALTERATION_NAMES[answer.id as Alteration],
          },
        }),
  };
}

const valueOf = (n: { duration: { value: string; dots: number } }) =>
  `${n.duration.value}${'.'.repeat(n.duration.dots)}`;

function checkWritten(q: Question<MotiveData>, answer: Answer): CheckResult {
  if (answer.kind !== 'melody')
    throw new Error(`Writing an alteration doesn't take ${answer.kind}`);
  const d = q.data;
  const m = motiveIn(d);
  const want = parseMelody(d.variant);
  const how = d.alteration as ExactAlteration;
  // Their notes, with the pitches the entry gives per sounding note.
  let k = 0;
  const yours: MelodyNote[] = answer.events.map((e) => {
    if (e.rest) return { pitch: null, duration: e.duration };
    const pitch = answer.columns[k]?.[0] ?? null;
    k++;
    return { pitch, duration: e.duration, ...(e.tie ? { tie: true } : {}) };
  });
  // The octave: whatever the first note that matches by name was written in.
  const firstWant = want.find((n) => n.pitch)?.pitch;
  const firstYours = yours.find((n) => n.pitch)?.pitch;
  const octave =
    firstWant && firstYours && samePitchName(firstWant, firstYours)
      ? firstYours.octave - firstWant.octave
      : 0;
  const problems: string[] = [];
  const marks: (CpMark | undefined)[] = [];
  if (yours.length === 0) problems.push('Nothing was written.');
  else {
    // Trailing rests don't matter: the entry fills the bar.
    const trim = (ns: readonly MelodyNote[]) => {
      const out = [...ns];
      while (out.at(-1)?.pitch === null) out.pop();
      return out;
    };
    const [a, b] = [trim(want), trim(yours)];
    if (a.length !== b.length || a.some((n, i) => valueOf(n) !== valueOf(b[i] as MelodyNote)))
      problems.push(
        `The rhythm should be ${a.map(valueOf).join(' ').replaceAll('q', '♩').replaceAll('8', '♪')}: ${how === 'augmentation' ? 'every value doubled' : how === 'diminution' ? 'every value halved' : how === 'retrograde' ? 'the values in reverse order' : 'the motive’s own'}.`,
      );
    let wrong = 0;
    b.forEach((n, i) => {
      const w = a[i];
      if (!n.pitch || !w?.pitch) return;
      if (!samePitch(n.pitch, { ...w.pitch, octave: w.pitch.octave + octave })) {
        marks[i] = 'wrong';
        wrong++;
      }
    });
    if (wrong > 0)
      problems.push(
        `${String(wrong)} note${wrong === 1 ? ' is' : 's are'} not the ${ALTERATION_NAMES[how].toLowerCase()}'s (marked).`,
      );
  }
  const correct = problems.length === 0;
  return {
    correct,
    feedback: {
      message: correct ? `Yes. ${EXPLAIN[how]}` : `${problems.join(' ')} ${EXPLAIN[how]}`,
      answer: notation(m.key, lines(m, want, ALTERATION_NAMES[how])),
      ...(correct || yours.length === 0
        ? {}
        : {
            given: notation(m.key, [melodyStaffLine('Yours', melodyClef(want), yours, marks)]),
          }),
      audio: [],
      timed: bothSound(m, want),
    },
  };
}

function check(q: Question<MotiveData>, answer: Answer): CheckResult {
  return q.mode === 'write' ? checkWritten(q, answer) : checkChoice(q, answer);
}

function solve(q: Question<MotiveData>): Answer {
  if (q.mode !== 'write') return { kind: 'choice', id: q.data.alteration };
  const v = parseMelody(q.data.variant);
  return {
    kind: 'melody',
    columns: v.flatMap((n) => (n.pitch ? [[n.pitch]] : [])),
    events: v.map((n) => ({ duration: n.duration, ...(n.pitch ? {} : { rest: true }) })),
  };
}

export const motiveGenerator: Generator<MotiveParams, MotiveData> = {
  id: 'motiveAlteration',
  modes: ['read', 'hear', 'write'],
  parse: (params) => {
    const parsed = parseWith(motiveParamsSchema, params);
    const motives = parsed.motives ?? MOTIVES.map((m) => m.id);
    for (const id of motives) if (!motive(id)) throw new Error(`Unknown motive "${id}"`);
    return {
      alterations: parsed.alterations,
      motives,
      maxKeyAccidentals: parsed.maxKeyAccidentals,
    };
  },
  generate,
  check,
  solve,
};
