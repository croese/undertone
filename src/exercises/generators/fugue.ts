/**
 * Fugal answers (book §30.8, M7d; DECISIONS "M7d decisions"), with `engine/fugue.ts` as the judge:
 * - read:  a subject and its answer on the staff → real or tonal?
 * - hear:  the subject, then its answer → real or tonal?
 * - write: a subject → write its answer, notes and rhythm (the melody entry of melodic dictation), at any
 *          octave. Wrong notes are marked and explained: a head 5̂ answered a 5th up instead of by 1̂, a 5̂
 *          after the head answered by 1̂, or a note that isn't the subject's a 5th up.
 * The subjects are Undertone's own (`content/fugueThemes.ts`). With `maxKeyAccidentals`, a subject moves to
 * another key of its mode, as the counterpoint drills move their cantus firmi.
 */
import { z } from 'zod';
import { type FugueAnswer, fugueAnswer } from '../../engine/fugue';
import {
  melodyClef,
  type MelodyNote,
  melodySound,
  melodyStaffLine,
  melodyTicks,
} from '../../engine/melody';
import { parseInterval, transpose } from '../../engine/interval';
import { degreeNote, degreeOfLetter, keyId, signatureCount } from '../../engine/key';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  samePitch,
  samePitchName,
} from '../../engine/pitch';
import {
  notationIssues,
  type RhythmEvent,
  soundingNotes,
  type TimeSignature,
  WHOLE,
} from '../../engine/rhythm';
import type { CpMark } from '../../engine/counterpoint';
import { pick, type Rng } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  Generator,
  Mode,
  Notation,
  Question,
  TimedSound,
} from '../framework/types';
import {
  FUGUE_SUBJECTS,
  fugueSubject,
  type FugueSubject,
  signaturesFor,
  subjectIn,
} from '../fugueThemes';
import { parseWith } from './shared';

const fugueParamsSchema = z
  .object({
    /** Subject ids from `content/fugueThemes.ts`; all by default. */
    subjects: z.array(z.string()).min(1).optional(),
    /** Move subjects to any key of their mode with up to this many sharps or flats; 0 keeps their own. */
    maxKeyAccidentals: z.number().int().min(0).max(4).default(0),
  })
  .strict();

export interface FugueParams {
  subjects: string[];
  maxKeyAccidentals: number;
}

export interface FugueData {
  subject: string;
  /** The key it was moved to, as a signature count (+ sharps, − flats); absent: the subject's own key. */
  signature?: number;
}

const QUARTER = 0.42;
const P4 = parseInterval('P4');
const P5 = parseInterval('P5');
const FOUR_FOUR: TimeSignature = { beats: 4, unit: 4 };
const KIND = { real: 'Real answer', tonal: 'Tonal answer' } as const;

const subjectOf = (d: FugueData): FugueSubject => {
  const s = fugueSubject(d.subject);
  if (!s) throw new Error(`Unknown fugue subject "${d.subject}"`);
  if (d.signature === undefined) return s;
  const moved = subjectIn(s, d.signature);
  if (!moved)
    throw new Error(`"${d.subject}" can't move to ${String(d.signature)} sharps or flats`);
  return moved;
};

const sounding = (notes: readonly MelodyNote[]) =>
  notes.flatMap((n, i) => (n.pitch ? [{ pitch: n.pitch, index: i }] : []));

/** "C–B–C–G": the head's notes. */
function headText(s: FugueSubject, a: FugueAnswer): string {
  return sounding(s.notes.slice(0, a.head))
    .map((n) => formatPitch(n.pitch))
    .join('–');
}

/** Why the answer is real or tonal, in a sentence or two. */
export function explain(s: FugueSubject, a: FugueAnswer): string {
  const [one, two, five] = [1, 2, 5].map((d) => formatPitchName(degreeNote(s.key, d)));
  if (a.tonal) {
    return `It's tonal: the subject's head, ${headText(s, a)}, has 5̂ (${String(five)}), and a tonal answer answers it with 1̂ (${String(one)}), not 2̂ (${String(two)}), so the answer starts by confirming the tonic. After the head, every note is a 5th up.`;
  }
  const first = sounding(s.notes)[0]?.pitch;
  const head =
    a.head === 0 || !first
      ? `the subject starts on ${String(first ? degreeOfLetter(s.key, first.letter) : 1)}̂, not on 1̂ or 5̂, so it has no head to adjust`
      : `the subject's head, ${headText(s, a)}, has no 5̂`;
  return `It's real: ${head}, so every note is answered a 5th up.`;
}

function bothLines(s: FugueSubject, a: FugueAnswer, markChanged: boolean): Notation {
  const marks: (CpMark | undefined)[] = [];
  if (markChanged) for (const i of a.changed) marks[i] = 'expected';
  return {
    clef: 'treble',
    keySignature: s.key,
    columns: [],
    lines: [
      melodyStaffLine('Subject', melodyClef(s.notes), s.notes),
      melodyStaffLine('Answer', melodyClef(a.notes), a.notes, marks),
    ],
  };
}

function bothSound(s: FugueSubject, a: FugueAnswer): TimedSound {
  const gap = (melodyTicks(s.notes) / (WHOLE / 4)) * QUARTER + QUARTER;
  return { notes: [...melodySound(s.notes, QUARTER), ...melodySound(a.notes, QUARTER, gap)] };
}

function generate(rng: Rng, params: FugueParams, mode: Mode): Question<FugueData> {
  const base = subjectOf({ subject: pick(rng, params.subjects) });
  const own = signatureCount(base.key);
  const signatures =
    params.maxKeyAccidentals > 0 ? signaturesFor(base, params.maxKeyAccidentals) : [];
  const signature = signatures.length > 0 ? pick(rng, signatures) : own;
  const data: FugueData = { subject: base.id, ...(signature !== own ? { signature } : {}) };
  const s = subjectOf(data);
  const a = fugueAnswer(s.notes, s.key);
  const id = `fugue-${s.id}-${keyId(s.key)}-${mode}`;
  const choice = {
    kind: 'choice' as const,
    options: [
      { id: 'real', label: 'Real' },
      { id: 'tonal', label: 'Tonal' },
    ],
  };
  if (mode === 'write') {
    return {
      id,
      generator: fugueGenerator.id,
      mode,
      prompt: {
        text: `A fugue subject in ${s.label}. Write its answer, in the subject's rhythm: real or tonal, as the subject needs. Any octave will do.`,
        staff: {
          clef: 'treble',
          keySignature: s.key,
          columns: [],
          lines: [melodyStaffLine('Subject', melodyClef(s.notes), s.notes)],
        },
        timed: { notes: melodySound(s.notes, QUARTER) },
      },
      input: {
        kind: 'melody',
        clef: melodyClef(a.notes),
        keySignature: s.key,
        timeSignature: FOUR_FOUR,
        bars: melodyTicks(s.notes) / WHOLE,
        given: [],
        givenRhythm: [],
      },
      data,
    };
  }
  return {
    id,
    generator: fugueGenerator.id,
    mode,
    prompt: {
      text:
        mode === 'hear'
          ? `A fugue subject in ${s.label}, then its answer. Is the answer real or tonal?`
          : `A fugue subject in ${s.label}, and its answer. Is the answer real or tonal?`,
      ...(mode === 'read' ? { staff: bothLines(s, a, false) } : {}),
      timed: bothSound(s, a),
    },
    input: choice,
    data,
  };
}

function checkChoice(q: Question<FugueData>, answer: Answer): CheckResult {
  if (answer.kind !== 'choice') throw new Error(`Fugue answers don't take ${answer.kind} here`);
  const s = subjectOf(q.data);
  const a = fugueAnswer(s.notes, s.key);
  const want = a.tonal ? 'tonal' : 'real';
  const correct = answer.id === want;
  return {
    correct,
    feedback: {
      message: `${correct ? 'Yes. ' : ''}${explain(s, a)}`,
      answer: bothLines(s, a, true),
      audio: [],
      timed: bothSound(s, a),
    },
    ...(correct
      ? {}
      : {
          confusion: {
            topic: 'fugueAnswer',
            expected: KIND[want],
            given: KIND[answer.id === 'tonal' ? 'tonal' : 'real'],
          },
        }),
  };
}

/** The answer as the melody entry writes it: pitches (one per sounding note) and the rhythm. */
function asEntry(notes: readonly MelodyNote[]): { columns: Pitch[][]; events: RhythmEvent[] } {
  return {
    columns: notes.flatMap((n) => (n.pitch ? [[n.pitch]] : [])),
    events: notes.map((n) => ({
      duration: n.duration,
      ...(n.pitch ? {} : { rest: true }),
      ...(n.tie ? { tie: true } : {}),
    })),
  };
}

function checkWritten(q: Question<FugueData>, answer: Answer): CheckResult {
  if (answer.kind !== 'melody') throw new Error(`Writing an answer doesn't take ${answer.kind}`);
  const s = subjectOf(q.data);
  const a = fugueAnswer(s.notes, s.key);
  const bars = melodyTicks(s.notes) / WHOLE;
  const want = soundingNotes(asEntry(a.notes).events, FOUR_FOUR);
  const wantPitches = sounding(a.notes);
  const subjectPitches = sounding(s.notes);
  const got = soundingNotes(answer.events, FOUR_FOUR);
  const gotAt = new Map(got.map((n) => [n.start, n]));
  const pitchAt = (index: number) => answer.columns[index]?.[0];

  // The octave: whatever the first note that lines up was written in.
  let shift: number | null = null;
  for (const [i, w] of want.entries()) {
    const g = gotAt.get(w.start);
    const p = g ? pitchAt(g.index) : undefined;
    const target = wantPitches[i]?.pitch;
    if (p && target && samePitchName(p, target)) {
      shift = p.octave - target.octave;
      break;
    }
  }
  const octave = shift ?? 0;

  const marks: (CpMark | undefined)[] = [];
  const problems: string[] = [];
  let missing = 0;
  let wroteReal = false;
  let wroteTonal = false;
  for (const [i, w] of want.entries()) {
    const g = gotAt.get(w.start);
    const target = wantPitches[i]?.pitch as Pitch;
    const from = subjectPitches[i]?.pitch as Pitch;
    if (!g) {
      missing++;
      continue;
    }
    const p = pitchAt(g.index);
    if (!p || samePitch(p, { ...target, octave: target.octave + octave })) continue;
    marks[g.index] = 'wrong';
    const fifthUp = transpose(from, P5);
    const wrote = formatPitch({ ...p, octave: p.octave - octave });
    const indexInSubject = subjectPitches[i]?.index ?? 0;
    const isFive = samePitchName(from, degreeNote(s.key, 5));
    let why: string;
    if (a.changed.includes(indexInSubject)) {
      if (samePitchName(p, fifthUp)) wroteReal = true;
      why = `answers the subject's ${formatPitch(from)}, 5̂ in its head: a tonal answer answers it with 1̂, ${formatPitch(target)}, not ${formatPitch(fifthUp)} (a 5th up).`;
    } else if (isFive && indexInSubject >= a.head) {
      if (samePitchName(p, transpose(from, P4))) wroteTonal = true;
      why = `answers the subject's ${formatPitch(from)}: that 5̂ comes after the head, so it's answered a 5th up, ${formatPitch(target)}.`;
    } else {
      why = `should be ${formatPitch(target)}: the subject's ${formatPitch(from)} a 5th up.`;
    }
    if (problems.length < 2) problems.push(`Note ${String(i + 1)} (${wrote}) ${why}`);
  }
  const wantStarts = new Set(want.map((n) => n.start));
  const extra = got.filter((g) => !wantStarts.has(g.start));
  for (const g of extra) marks[g.index] = 'wrong';
  if (answer.events.length === 0) problems.unshift('Nothing was written.');
  else if (missing > 0 || extra.length > 0)
    problems.unshift('The answer has the subject’s rhythm: some notes start in different places.');
  for (const issue of notationIssues(answer.events, FOUR_FOUR, { bars })) {
    if (issue.kind === 'tooLong' || issue.kind === 'tooShort') {
      problems.push(
        `It fills ${issue.kind === 'tooLong' ? 'more' : 'less'} than the subject's ${bars === 1 ? 'bar' : `${String(bars)} bars`}.`,
      );
      break;
    }
  }
  const correct = problems.length === 0;
  const yours: MelodyNote[] = answer.events.map((e, i) => {
    const before = answer.events.slice(0, i).filter((x) => !x.rest).length;
    return {
      pitch: e.rest ? null : (answer.columns[before]?.[0] ?? null),
      duration: e.duration,
      ...(e.tie ? { tie: true } : {}),
    };
  });
  // Marks above are by sounding-note index (as the melody entry numbers its columns); the staff wants event
  // indices.
  const eventMarks: (CpMark | undefined)[] = [];
  let k = 0;
  answer.events.forEach((e, i) => {
    if (e.rest) return;
    eventMarks[i] = marks[k];
    k++;
  });
  const confusion =
    wroteReal || wroteTonal
      ? {
          topic: 'fugueAnswer',
          expected: KIND[a.tonal ? 'tonal' : 'real'],
          given: KIND[wroteReal ? 'real' : 'tonal'],
        }
      : undefined;
  return {
    correct,
    feedback: {
      message: correct
        ? `Yes. ${explain(s, a)}`
        : `${problems.slice(0, 3).join(' ')} ${explain(s, a)}`,
      answer: bothLines(s, a, true),
      ...(answer.events.length > 0 && !correct
        ? {
            given: {
              clef: 'treble',
              keySignature: s.key,
              columns: [],
              lines: [melodyStaffLine('Your answer', melodyClef(a.notes), yours, eventMarks)],
            },
          }
        : {}),
      audio: [],
      timed: bothSound(s, a),
    },
    ...(confusion && !correct ? { confusion } : {}),
  };
}

function check(q: Question<FugueData>, answer: Answer): CheckResult {
  return q.mode === 'write' ? checkWritten(q, answer) : checkChoice(q, answer);
}

function solve(q: Question<FugueData>): Answer {
  const s = subjectOf(q.data);
  const a = fugueAnswer(s.notes, s.key);
  if (q.mode === 'write') return { kind: 'melody', ...asEntry(a.notes) };
  return { kind: 'choice', id: a.tonal ? 'tonal' : 'real' };
}

export const fugueGenerator: Generator<FugueParams, FugueData> = {
  id: 'fugueAnswer',
  modes: ['read', 'hear', 'write'],
  parse: (params) => {
    const parsed = parseWith(fugueParamsSchema, params);
    const subjects = parsed.subjects ?? FUGUE_SUBJECTS.map((s) => s.id);
    for (const id of subjects)
      if (!fugueSubject(id)) throw new Error(`Unknown fugue subject "${id}"`);
    return { subjects, maxKeyAccidentals: parsed.maxKeyAccidentals };
  },
  generate,
  check,
  solve,
};
