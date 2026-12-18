/**
 * Species counterpoint (book ch. 30, M7c): a counterpoint written against a cantus firmus (c.f.) of whole notes,
 * one bar per c.f. note, in two voices. Each species has a fixed rhythm (DECISIONS "M7c decisions"): first
 * species a whole note a bar, second two half notes, third four quarters, fourth a half rest and then half notes
 * tied over each barline; the last bar is a whole note. So a counterpoint is just its pitches, one per entry
 * slot (`CpLine`), and `cpRhythm` lays the slots out in time.
 *
 * `checkCounterpoint` applies the book's rules (§30.2–30.5, numbered there; quoted in each rule's message) and
 * two warnings from the rules of melody (§26.5) and common practice. `solveCounterpoint` writes a correct
 * counterpoint (model answers, "find the error"); `counterpointSound` plays both voices.
 *
 * Modes: Fux's cantus firmi are modal (D dorian, E phrygian …). A mode is its final and its name; its key
 * signature is the parent major's (`modeKey`). The leading tone is raised at the cadence in dorian,
 * mixolydian and aeolian (book §30.2 rule 3); in aeolian (and minor) the 6th may be raised on the way up to it.
 */
import {
  intervalBetween,
  intervalLongName,
  letterSteps,
  simpleNumber,
  type SpelledInterval,
} from './interval';
import { key, type KeyContext } from './key';
import {
  formatPitch,
  formatPitchName,
  type Pitch,
  type PitchName,
  mod,
  pitchClass,
  pitchToMidi,
  samePitchName,
  spellMidiWithLetter,
} from './pitch';
import type { Clef } from './notation';
import type { TimedNote } from './rhythmPlayback';
import { scale, type ScaleType } from './scale';
import { spellMidi } from './spelling';

export type Species = 1 | 2 | 3 | 4;

export const MODE_NAMES = [
  'ionian',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'aeolian',
  'major',
  'minor',
] as const;
/** Church modes, plus major and minor (ionian and aeolian under their usual names) for original c.f.s. */
export type ModeName = (typeof MODE_NAMES)[number];

export interface CpMode {
  final: PitchName;
  mode: ModeName;
}

export interface CpExercise {
  cf: readonly Pitch[];
  mode: CpMode;
  species: Species;
  /** The c.f. is the upper voice, the counterpoint below it. Fourth species is written above (book §30.5). */
  cfAbove: boolean;
}

/** The counterpoint's pitches, one per entry slot (null: not written yet). */
export type CpLine = readonly (Pitch | null)[];

// ── Rhythm ────────────────────────────────────────────────────────────────────────────────────────

/** One note (or rest) of the counterpoint in time. Lengths and onsets in quarter notes; a bar is 4. */
export interface CpEvent {
  /** The entry slot this note is; null for a rest or the tied-over half of the slot before (fourth species). */
  slot: number | null;
  /** The slot whose pitch sounds here: `slot`, the tied note's slot, or null for a rest. */
  source: number | null;
  bar: number;
  beat: number;
  length: number;
  /** Tied over to the next event. */
  tie: boolean;
}

/** How many notes you write against a c.f. of `bars` notes. */
export function slotCount(species: Species, bars: number): number {
  if (bars === 0) return 0;
  if (species === 1 || species === 4) return bars;
  return (species === 2 ? 2 : 4) * (bars - 1) + 1;
}

/** The counterpoint's rhythm: every event, bar by bar, the last bar a whole note. */
export function cpRhythm(species: Species, bars: number): CpEvent[] {
  const out: CpEvent[] = [];
  let slot = 0;
  const note = (bar: number, beat: number, length: number, tie = false) => {
    out.push({ slot, source: slot, bar, beat, length, tie });
    slot++;
  };
  for (let bar = 0; bar < bars; bar++) {
    if (bar === bars - 1) {
      note(bar, 0, 4);
      continue;
    }
    if (species === 1) note(bar, 0, 4);
    else if (species === 2) for (const b of [0, 2]) note(bar, b, 2);
    else if (species === 3) for (const b of [0, 1, 2, 3]) note(bar, b, 1);
    else {
      // Fourth species: a half rest, then each bar's second half tied over into the next (not into the last).
      if (bar === 0) out.push({ slot: null, source: null, bar, beat: 0, length: 2, tie: false });
      else out.push({ slot: null, source: slot - 1, bar, beat: 0, length: 2, tie: false });
      note(bar, 2, 2, bar < bars - 2);
    }
  }
  return out;
}

// ── Modes ─────────────────────────────────────────────────────────────────────────────────────────

const SCALE_OF: Record<ModeName, ScaleType> = {
  ionian: 'ionian',
  dorian: 'dorian',
  phrygian: 'phrygian',
  lydian: 'lydian',
  mixolydian: 'mixolydian',
  aeolian: 'aeolian',
  major: 'major',
  minor: 'naturalMinor',
};

/** Steps from the parent major's tonic up to the final (dorian is the mode on 2̂ of major…). */
const STEPS_ABOVE_PARENT: Record<ModeName, number> = {
  ionian: 0,
  major: 0,
  dorian: 1,
  phrygian: 2,
  lydian: 3,
  mixolydian: 4,
  aeolian: 5,
  minor: 5,
};

/** The mode's seven notes from its final. */
export function modeNotes(m: CpMode): PitchName[] {
  return scale(m.final, SCALE_OF[m.mode]).map((p) => ({
    letter: p.letter,
    accidental: p.accidental,
  }));
}

/** "D dorian", "C major". */
export function modeLabel(m: CpMode): string {
  return `${formatPitchName(m.final)} ${m.mode}`;
}

/** The key signature: the parent major's (a minor key for aeolian and minor, the same signature). */
export function modeKey(m: CpMode): KeyContext {
  if (m.mode === 'aeolian' || m.mode === 'minor') return key(m.final, 'minor');
  const notes = modeNotes(m);
  return key(notes[(7 - STEPS_ABOVE_PARENT[m.mode]) % 7] as PitchName, 'major');
}

/** A note's scale degree in the mode, 1–7, by letter. */
export function degreeOf(m: CpMode, p: PitchName): number {
  return letterSteps(m.final.letter, p.letter) + 1;
}

/** The note a degree names in the mode. */
function degreeNote(m: CpMode, degree: number): PitchName {
  return modeNotes(m)[degree - 1] as PitchName;
}

/**
 * The note before the final at a cadence: 7̂ a half step below the final, raised where the mode has a whole step
 * (C♯ in D dorian, F♯ in G mixolydian, G♯ in A aeolian); phrygian keeps its whole step (D–E).
 */
export function leadingTone(m: CpMode): PitchName {
  const seventh = degreeNote(m, 7);
  if (m.mode === 'phrygian') return seventh;
  const gap = (pitchClass(m.final) - pitchClass(seventh) + 12) % 12;
  return gap === 2 ? { ...seventh, accidental: seventh.accidental + 1 } : seventh;
}

/** The notes a counterpoint may use: the mode's, its leading tone, and in aeolian or minor the raised 6th. */
export function allowedNotes(m: CpMode): PitchName[] {
  const out = modeNotes(m);
  const lt = leadingTone(m);
  if (!out.some((n) => samePitchName(n, lt))) out.push(lt);
  if (m.mode === 'aeolian' || m.mode === 'minor') {
    const sixth = degreeNote(m, 6);
    out.push({ ...sixth, accidental: sixth.accidental + 1 });
  }
  return out;
}

// ── Intervals ─────────────────────────────────────────────────────────────────────────────────────

const simple = (i: SpelledInterval) => simpleNumber(i.number);

/** Unison, 3rds, perfect 5th, 6ths, octave, and their compounds (book §30.2 rule 4). The 4th is dissonant. */
export function isConsonant(i: SpelledInterval): boolean {
  const s = simple(i);
  if (s === 1 || s === 5 || s === 8) return i.quality === 'P';
  return (s === 3 || s === 6) && (i.quality === 'M' || i.quality === 'm');
}

/** A perfect unison, 5th or octave (or compound). */
export function isPerfectConsonance(i: SpelledInterval): boolean {
  const s = simple(i);
  return (s === 1 || s === 5 || s === 8) && i.quality === 'P';
}

/** Unison and octave count as one class (parallel octaves include unison to octave). */
const perfectClass = (i: SpelledInterval) => (simple(i) === 5 ? 5 : 8);

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
const motion = (a: Pitch, b: Pitch) => sign(pitchToMidi(b) - pitchToMidi(a));

/**
 * A melodic interval the counterpoint may move by (book §30.2 rule 5): a step, a 3rd, a perfect 4th or 5th, a
 * rising minor 6th, an octave. A repeated note is a rule of its own.
 */
function allowedMove(a: Pitch, b: Pitch): boolean {
  const i = intervalBetween(a, b);
  const up = pitchToMidi(b) > pitchToMidi(a);
  switch (i.number) {
    case 2:
    case 3:
      return i.quality === 'M' || i.quality === 'm';
    case 4:
    case 5:
    case 8:
      return i.quality === 'P';
    case 6:
      return i.quality === 'm' && up;
    default:
      return false;
  }
}

const isStep = (a: Pitch, b: Pitch) => {
  const i = intervalBetween(a, b);
  return i.number === 2 && (i.quality === 'M' || i.quality === 'm');
};

// ── Rules ─────────────────────────────────────────────────────────────────────────────────────────

export type CpRuleId =
  | 'cpStart'
  | 'cpEnd'
  | 'cpCadence'
  | 'cpDissonance'
  | 'cpWeakDissonance'
  | 'cpSuspension'
  | 'cpParallel'
  | 'cpDirect'
  | 'cpDownbeatParallels'
  | 'cpImperfectRun'
  | 'cpLeap'
  | 'cpRepeated'
  | 'cpTritoneOutline'
  | 'cpForeign'
  | 'cpLeapRecovery'
  | 'cpCrossing';

export interface CpRule {
  severity: 'error' | 'warning';
  /** Short name, for lists and "which rule?" choices. */
  name: string;
  /** Book section. */
  section: string;
}

export const CP_RULES: Record<CpRuleId, CpRule> = {
  cpStart: { severity: 'error', name: 'Doesn’t begin on a unison or octave', section: '30.2' },
  cpEnd: { severity: 'error', name: 'Doesn’t end on a unison or octave', section: '30.2' },
  cpCadence: { severity: 'error', name: 'Not the cadence formula', section: '30.2' },
  cpDissonance: { severity: 'error', name: 'Dissonance on a strong beat', section: '30.2' },
  cpWeakDissonance: {
    severity: 'error',
    name: 'Weak-beat dissonance that isn’t allowed',
    section: '30.3',
  },
  cpSuspension: {
    severity: 'error',
    name: 'Suspension not resolved down by step',
    section: '30.5',
  },
  cpParallel: { severity: 'error', name: 'Parallel 5ths or octaves', section: '30.2' },
  cpDirect: { severity: 'error', name: 'Direct 5th or octave', section: '30.2' },
  cpDownbeatParallels: {
    severity: 'error',
    name: '5ths or octaves on successive downbeats',
    section: '30.3',
  },
  cpImperfectRun: {
    severity: 'error',
    name: 'More than three 3rds or 6ths in a row',
    section: '30.2',
  },
  cpLeap: { severity: 'error', name: 'A leap that isn’t allowed', section: '30.2' },
  cpRepeated: { severity: 'error', name: 'Repeated note', section: '30.2' },
  cpTritoneOutline: { severity: 'error', name: 'Outlined tritone', section: '30.2' },
  cpForeign: { severity: 'error', name: 'Note outside the mode', section: '30.2' },
  cpLeapRecovery: {
    severity: 'warning',
    name: 'Big leap not followed by a step back',
    section: '26.5',
  },
  cpCrossing: { severity: 'warning', name: 'Voices cross', section: '30.2' },
};

export const CP_RULE_IDS = Object.keys(CP_RULES) as CpRuleId[];

export interface CpViolation {
  rule: CpRuleId;
  severity: 'error' | 'warning';
  /** The counterpoint's slots involved, to mark on the staff. */
  slots: number[];
  /** The bar it's in (0-based). */
  bar: number;
  message: string;
}

const barName = (bar: number) => `bar ${String(bar + 1)}`;
const name = (i: SpelledInterval) => intervalLongName(i);

/** What a check needs about an exercise, worked out once (the solver checks the same exercise many times). */
interface Prepared {
  rhythm: CpEvent[];
  own: PitchName[];
  /** The raised leading tone, when the mode's 7th is a whole step below the final. */
  raised7: PitchName | null;
  /** The raised 6th (aeolian and minor). */
  raised6: PitchName | null;
}

const PREPARED = new WeakMap<CpExercise, Prepared>();

function prepared(ex: CpExercise): Prepared {
  let p = PREPARED.get(ex);
  if (!p) {
    const own = modeNotes(ex.mode);
    const lt = leadingTone(ex.mode);
    const raised7 = own.some((n) => samePitchName(n, lt)) ? null : lt;
    const sixth = own[5] as PitchName;
    const raised6 =
      ex.mode.mode === 'aeolian' || ex.mode.mode === 'minor'
        ? { ...sixth, accidental: sixth.accidental + 1 }
        : null;
    p = { rhythm: cpRhythm(ex.species, ex.cf.length), own, raised7, raised6 };
    PREPARED.set(ex, p);
  }
  return p;
}

/** A sounding note of the counterpoint, with the c.f. note under (or over) it. */
interface Sounding extends CpEvent {
  pitch: Pitch | null;
  cf: Pitch;
}

/** Check a counterpoint, complete or not: rules that need a note not written yet wait for it. */
export function checkCounterpoint(ex: CpExercise, line: CpLine): CpViolation[] {
  const bars = ex.cf.length;
  const out: CpViolation[] = [];
  const add = (rule: CpRuleId, bar: number, slots: number[], message: string) => {
    out.push({ rule, severity: CP_RULES[rule].severity, bar, slots, message });
  };
  const events: Sounding[] = prepared(ex).rhythm.map((e) => ({
    ...e,
    pitch: e.source === null ? null : (line[e.source] ?? null),
    cf: ex.cf[e.bar] as Pitch,
  }));
  const slots = events.filter((e) => e.slot !== null);
  const at = (slot: number) => line[slot] ?? null;
  const last = slotCount(ex.species, bars) - 1;
  const fmt = formatPitch;
  const against = (e: Sounding) => `${fmt(e.pitch as Pitch)} against ${fmt(e.cf)}`;

  // The notes of the mode (book §30.2 rule 3: the leading tone is raised at the cadence; in aeolian and minor the
  // 6th too, on the way up to it). In a church mode the raised notes belong to the last two bars; in minor they
  // may come anywhere. Either way the raised 7th goes up to the final, and the raised 6th up to the raised 7th.
  const { own, raised7, raised6 } = prepared(ex);
  const tonal = ex.mode.mode === 'minor';
  for (const e of slots) {
    const p = e.pitch;
    if (!p || e.slot === null) continue;
    const isOwn = own.some((n) => samePitchName(n, p));
    const is7 = !!raised7 && samePitchName(raised7, p);
    const is6 = !!raised6 && samePitchName(raised6, p);
    const next = at(e.slot + 1);
    // Third species may turn away from the raised 7th and come back to it on the bar's last quarter (the 7̂–5̂–6̂–7̂
    // cadence below the c.f.); it rises from there. Until that quarter is written, it waits.
    const back = at(e.slot + 3);
    const returns =
      raised7 !== null &&
      ex.species === 3 &&
      e.beat === 0 &&
      e.slot + 3 < last &&
      (back === null || samePitchName(raised7, back));
    if (!isOwn && !is7 && !is6) {
      add(
        'cpForeign',
        e.bar,
        [e.slot],
        `${fmt(p)} in ${barName(e.bar)} isn't in ${modeLabel(ex.mode)}: only its own notes, and at the cadence its raised leading tone${raised7 ? `, ${formatPitchName(raised7)}` : ''}${raised6 ? ` (and ${formatPitchName(raised6)} on the way up to it)` : ''}.`,
      );
    } else if ((is7 || is6) && !tonal && e.bar < bars - 2) {
      add(
        'cpForeign',
        e.bar,
        [e.slot],
        `${fmt(p)} in ${barName(e.bar)} is the raised ${is7 ? 'leading tone' : '6th'}: in ${modeLabel(ex.mode)} it belongs to the cadence, the last two bars. Elsewhere use ${formatPitchName({ ...p, accidental: p.accidental - 1 })}.`,
      );
    } else if (next && is7 && !returns && degreeOf(ex.mode, next) !== 1) {
      add(
        'cpForeign',
        e.bar,
        [e.slot, e.slot + 1],
        `The raised leading tone ${fmt(p)} (${barName(e.bar)}) should rise to the final${ex.species === 3 ? ' (or, from the bar’s first quarter, come back to it on the last)' : ''}; it goes to ${fmt(next)}.`,
      );
    } else if (next && is6 && !(raised7 && samePitchName(raised7, next))) {
      add(
        'cpForeign',
        e.bar,
        [e.slot, e.slot + 1],
        `The raised 6th ${fmt(p)} (${barName(e.bar)}) leads up to the raised leading tone${raised7 ? `, ${formatPitchName(raised7)}` : ''}; it goes to ${fmt(next)}.`,
      );
    }
  }

  // Beginning and end: a unison or octave (fourth species: an octave above, after a half rest).
  const first = slots[0];
  if (first?.pitch) {
    const i = intervalBetween(first.pitch, first.cf);
    const ok =
      ex.species === 4
        ? i.quality === 'P' && simple(i) === 8 && pitchToMidi(first.pitch) > pitchToMidi(first.cf)
        : i.quality === 'P' && (simple(i) === 1 || simple(i) === 8);
    if (!ok)
      add(
        'cpStart',
        0,
        [0],
        `The counterpoint begins on a ${name(i)} (${against(first)}). ${ex.species === 4 ? 'Fourth species begins, after a half rest, an octave above the c.f.' : 'Begin on a unison or an octave.'}`,
      );
  }
  const end = slots.find((e) => e.slot === last);
  if (end?.pitch) {
    const i = intervalBetween(end.pitch, end.cf);
    if (!(i.quality === 'P' && (simple(i) === 1 || simple(i) === 8)))
      add(
        'cpEnd',
        end.bar,
        [last],
        `The counterpoint ends on a ${name(i)} (${against(end)}). End on a unison or an octave.`,
      );
  }

  cadenceCheck(ex, line, add);

  // Strong beats are consonant: every note in first species, each downbeat in second and third, and in fourth
  // the second half of each bar (the tied note on the downbeat may be a suspension).
  for (const e of events) {
    if (!e.pitch || e.slot === null) continue;
    const strong = ex.species === 4 ? e.beat === 2 || e.bar === bars - 1 : e.beat === 0;
    if (!strong) continue;
    const i = intervalBetween(e.pitch, e.cf);
    if (!isConsonant(i))
      add(
        'cpDissonance',
        e.bar,
        [e.slot],
        `${against(e)} in ${barName(e.bar)} is a ${name(i)}: a dissonance where only consonances go (unison, 3rd, perfect 5th, 6th, octave).${ex.species === 4 ? ' The second half of each bar is always consonant.' : ''}`,
      );
  }

  // Weak beats (second and third species): a dissonance must be a passing tone, or in third species a neighbour
  // tone or the cambiata's second note. The book (§30.4) names only passing tones and the cambiata; lesson 30.4
  // teaches the neighbour too, as most texts do (DECISIONS "M7c decisions").
  if (ex.species === 2 || ex.species === 3) {
    slots.forEach((e, k) => {
      if (!e.pitch || e.beat === 0 || e.slot === null) return;
      const i = intervalBetween(e.pitch, e.cf);
      if (isConsonant(i)) return;
      const prev = slots[k - 1]?.pitch;
      const next = slots[k + 1]?.pitch;
      if (!prev || !next) return;
      const passing =
        isStep(prev, e.pitch) &&
        isStep(e.pitch, next) &&
        motion(prev, e.pitch) === motion(e.pitch, next);
      if (passing) return;
      const neighbour =
        ex.species === 3 &&
        isStep(prev, e.pitch) &&
        pitchToMidi(prev) === pitchToMidi(next) &&
        prev.letter === next.letter;
      if (neighbour) return;
      if (ex.species === 3 && e.beat === 1) {
        const third = slots[k + 2]?.pitch;
        const leapDown = (a: Pitch, b: Pitch) =>
          intervalBetween(a, b).number === 3 && motion(a, b) < 0;
        if (
          third &&
          isStep(prev, e.pitch) &&
          motion(prev, e.pitch) < 0 &&
          leapDown(e.pitch, next) &&
          isStep(next, third) &&
          motion(next, third) > 0
        )
          return;
      }
      add(
        'cpWeakDissonance',
        e.bar,
        [e.slot],
        `${against(e)} in ${barName(e.bar)} is a ${name(i)}, ${ex.species === 3 ? "a dissonance that isn't a passing or neighbour tone: approach it by step and leave it by step, going on in the same direction or back to the note before (or make it the second note of a cambiata)" : "a dissonance that isn't a passing tone: approach it and leave it by step, in the same direction"}.`,
      );
    });
  }

  // Fourth species: a dissonant tied note is a suspension, 7–6 or 4–3, resolving down by step.
  if (ex.species === 4) {
    for (const e of events) {
      if (e.slot !== null || e.source === null || !e.pitch) continue;
      const i = intervalBetween(e.pitch, e.cf);
      if (isConsonant(i)) continue;
      const resolution = at(e.source + 1);
      const s = simple(i);
      const tied = [e.source, ...(resolution ? [e.source + 1] : [])];
      if (s === 2 || s === 9) {
        add(
          'cpSuspension',
          e.bar,
          tied,
          `${against(e)} in ${barName(e.bar)} makes a ${s === 2 ? '2–1' : '9–8'} suspension. Above the c.f., only 7–6 and 4–3 suspensions are allowed.`,
        );
      } else if (resolution && !(isStep(e.pitch, resolution) && motion(e.pitch, resolution) < 0)) {
        add(
          'cpSuspension',
          e.bar,
          tied,
          `The suspended ${fmt(e.pitch)} in ${barName(e.bar)} (a ${name(i)} against ${fmt(e.cf)}) must resolve down by step; it goes to ${fmt(resolution)}.`,
        );
      }
    }
  }

  // Motion into a perfect consonance: only by contrary motion (book §30.2 rule 4b; across barlines in second and
  // third species). Fourth species ties over every barline: the motion is oblique.
  if (ex.species !== 4) {
    for (let bar = 1; bar < bars; bar++) {
      const down = events.find((e) => e.bar === bar && e.beat === 0);
      const before = [...events].reverse().find((e) => e.bar === bar - 1);
      if (!down?.pitch || !before?.pitch || down.slot === null || before.slot === null) continue;
      const i = intervalBetween(down.pitch, down.cf);
      if (!isPerfectConsonance(i)) continue;
      const cp = motion(before.pitch, down.pitch);
      const cf = motion(before.cf, down.cf);
      if (cp === 0 || cp !== cf) continue;
      const was = intervalBetween(before.pitch, before.cf);
      const kind = perfectClass(i) === 5 ? '5ths' : 'octaves';
      if (isPerfectConsonance(was) && perfectClass(was) === perfectClass(i))
        add(
          'cpParallel',
          bar,
          [before.slot, down.slot],
          `Parallel ${kind} from ${barName(bar - 1)} to ${barName(bar)} (${fmt(before.pitch)}–${fmt(down.pitch)} against ${fmt(before.cf)}–${fmt(down.cf)}).`,
        );
      else
        add(
          'cpDirect',
          bar,
          [before.slot, down.slot],
          `A direct ${perfectClass(i) === 5 ? '5th' : 'octave'} into ${barName(bar)}: both voices move ${cp > 0 ? 'up' : 'down'} into a perfect ${perfectClass(i) === 5 ? '5th' : simple(i) === 1 ? 'unison' : 'octave'} (${against(down)}). Approach a perfect consonance by contrary motion.`,
        );
    }
  }

  // Second species: no octaves on successive downbeats, nor 5ths unless the line leaps a 4th or more between.
  if (ex.species === 2) {
    for (let bar = 1; bar < bars; bar++) {
      const a = events.find((e) => e.bar === bar - 1 && e.beat === 0);
      const weak = events.find((e) => e.bar === bar - 1 && e.beat === 2);
      const b = events.find((e) => e.bar === bar && e.beat === 0);
      if (!a?.pitch || !b?.pitch || a.slot === null || b.slot === null) continue;
      const [ia, ib] = [intervalBetween(a.pitch, a.cf), intervalBetween(b.pitch, b.cf)];
      if (!isPerfectConsonance(ia) || !isPerfectConsonance(ib)) continue;
      if (perfectClass(ia) !== perfectClass(ib)) continue;
      const fifths = perfectClass(ia) === 5;
      const leap = weak?.pitch ? intervalBetween(a.pitch, weak.pitch).number >= 4 : false;
      if (fifths && leap) continue;
      add(
        'cpDownbeatParallels',
        bar,
        [a.slot, b.slot],
        `${fifths ? '5ths' : 'Octaves'} on the downbeats of ${barName(bar - 1)} and ${barName(bar)}: the half note between doesn't break them up${fifths ? ' (it would take a leap of a 4th or more)' : ''}.`,
      );
    }
  }

  // First species: no more than three 3rds, or three 6ths, in a row.
  if (ex.species === 1) {
    let run: Sounding[] = [];
    let kind = 0;
    const flush = () => {
      if (run.length > 3)
        add(
          'cpImperfectRun',
          run[3]?.bar ?? 0,
          run.map((e) => e.slot as number),
          `${String(run.length)} ${kind === 3 ? '3rds' : '6ths'} in a row, ${barName(run[0]?.bar ?? 0)} to ${barName(run.at(-1)?.bar ?? 0)}: no more than three, or the voices lose their independence.`,
        );
    };
    for (const e of slots) {
      const s = e.pitch ? simple(intervalBetween(e.pitch, e.cf)) : 0;
      const k = s === 3 || s === 6 ? s : 0;
      if (k !== 0 && k === kind) run.push(e);
      else {
        flush();
        run = k ? [e] : [];
        kind = k;
      }
    }
    flush();
  }

  // The line: leaps allowed, no repeated notes, big leaps turned back, no outlined tritone.
  for (let s = 1; s <= last; s++) {
    const [a, b] = [at(s - 1), at(s)];
    if (!a || !b) continue;
    const bar = slots[s]?.bar ?? 0;
    if (pitchToMidi(a) === pitchToMidi(b) && a.letter === b.letter) {
      add(
        'cpRepeated',
        bar,
        [s - 1, s],
        `The counterpoint repeats ${fmt(b)} (${barName(bar)}). Avoid repeated notes.`,
      );
    } else if (!allowedMove(a, b)) {
      const i = intervalBetween(a, b);
      add(
        'cpLeap',
        bar,
        [s - 1, s],
        `The counterpoint moves a ${name(i)} ${motion(a, b) > 0 ? 'up' : 'down'}, ${fmt(a)}–${fmt(b)} (${barName(bar)}). Leap only by a 3rd, a perfect 4th or 5th, a rising minor 6th or an octave.${raised6 && raised7 && samePitchName(raised7, b) && degreeOf(ex.mode, a) === 6 && i.quality === 'A' ? ` On the way up to ${formatPitchName(raised7)}, raise the 6th too: ${formatPitchName(raised6)}.` : ''}`,
      );
    }
    const c = at(s + 1);
    if (c && intervalBetween(a, b).number >= 5) {
      const back = motion(b, c) === -motion(a, b);
      if (!back)
        add(
          'cpLeapRecovery',
          bar,
          [s - 1, s, s + 1],
          `After the leap ${fmt(a)}–${fmt(b)} (${barName(bar)}), the line ${motion(b, c) === 0 ? 'stays' : 'goes on the same way'}. Turn back after a leap of a 5th or more, best by step.`,
        );
    }
  }
  tritoneCheck(line, slots, add);

  // Crossing (a warning: the book keeps the c.f. below or above throughout).
  for (const e of events) {
    if (!e.pitch || e.source === null || e.slot === null) continue;
    const crossed = ex.cfAbove
      ? pitchToMidi(e.pitch) > pitchToMidi(e.cf)
      : pitchToMidi(e.pitch) < pitchToMidi(e.cf);
    if (crossed)
      add(
        'cpCrossing',
        e.bar,
        [e.slot],
        `In ${barName(e.bar)} the counterpoint (${fmt(e.pitch)}) crosses ${ex.cfAbove ? 'above' : 'below'} the c.f. (${fmt(e.cf)}).`,
      );
  }
  return out;
}

type Add = (rule: CpRuleId, bar: number, slots: number[], message: string) => void;

/**
 * The cadence (book §30.2 rule 3, §30.3 rule 2, §30.4 rule 2, §30.5 rule 3): the counterpoint reaches the final
 * by step from its leading tone (from 2̂ if the c.f. has the leading tone), and in second to fourth species the
 * bar before the last has a set formula.
 */
function cadenceCheck(ex: CpExercise, line: CpLine, add: Add): void {
  const bars = ex.cf.length;
  const last = slotCount(ex.species, bars) - 1;
  const final = line[last];
  const before = line[last - 1];
  const m = ex.mode;
  const cfPenult = ex.cf[bars - 2];
  if (!cfPenult) return;
  const lt = leadingTone(m);
  const cfDegree = degreeOf(m, cfPenult);
  if (final && before) {
    const wanted = cfDegree === 7 ? degreeNote(m, 2) : lt;
    const ok =
      samePitchName(before, wanted) &&
      isStep(before, final) &&
      degreeOf(m, final) === 1 &&
      Math.abs(pitchToMidi(final) - pitchToMidi(before)) <= 2;
    if (!ok)
      add(
        'cpCadence',
        bars - 1,
        [last - 1, last],
        `Reach the final by step from ${formatPitchName(wanted)} (${cfDegree === 7 ? '2̂, as the c.f. has the leading tone' : '7̂, the leading tone'}), in contrary motion to the c.f.: here it's ${formatPitch(before)}–${formatPitch(final)}.`,
      );
  }
  const penult = bars - 2;
  const degreesIn = (from: number, count: number) => {
    const notes = Array.from({ length: count }, (_, k) => line[from + k] ?? null);
    return notes.every((p) => p) ? notes.map((p) => degreeOf(m, p as Pitch)) : null;
  };
  if (ex.species === 2) {
    const got = degreesIn(2 * penult, 1);
    const want = ex.cfAbove ? (m.mode === 'phrygian' ? 4 : 5) : 6;
    if (got && got[0] !== want)
      add(
        'cpCadence',
        penult,
        [2 * penult],
        `In the bar before the last, second species ${ex.cfAbove ? `below the c.f. goes ${m.mode === 'phrygian' ? '4̂–7̂ (a 6th, then a 3rd)' : '5̂–7̂ (a 5th, then a 3rd)'}` : 'above the c.f. goes 6̂–7̂ (a 5th, then a 6th)'} against the c.f.'s 2̂; this one starts on ${String(got[0])}̂.`,
      );
  }
  if (ex.species === 3) {
    const got = degreesIn(4 * penult, 4);
    // Below a phrygian c.f. (F–E), 7–5–6–7 puts B against F, a tritone reached by leap: 4–5–6–7 passes through
    // it instead (the book gives a phrygian exception for second species only; DECISIONS "M7c decisions").
    const formulas = ex.cfAbove
      ? m.mode === 'phrygian'
        ? [
            [7, 5, 6, 7],
            [4, 5, 6, 7],
          ]
        : [[7, 5, 6, 7]]
      : [
          [4, 5, 6, 7],
          [2, 1, 6, 7],
        ];
    if (got && !formulas.some((f) => f.every((d, k) => d === got[k])))
      add(
        'cpCadence',
        penult,
        [0, 1, 2, 3].map((k) => 4 * penult + k),
        `In the bar before the last, third species ${ex.cfAbove ? `below the c.f. goes 7̂–5̂–6̂–7̂${m.mode === 'phrygian' ? ' (in phrygian, 4̂–5̂–6̂–7̂)' : ''}` : 'above the c.f. goes 4̂–5̂–6̂–7̂, or the cambiata 2̂–1̂–6̂–7̂'}; this one goes ${got.map((d) => `${String(d)}̂`).join('–')}.`,
      );
  }
  if (ex.species === 4) {
    const tied = line[penult - 1];
    const resolution = line[penult];
    if (tied && resolution) {
      const [a, b] = [intervalBetween(tied, cfPenult), intervalBetween(resolution, cfPenult)];
      if (simple(a) !== 7 || simple(b) !== 6)
        add(
          'cpCadence',
          penult,
          [penult - 1, penult],
          `The bar before the last holds a 7–6 suspension over the c.f.'s ${formatPitch(cfPenult)}: here it's ${String(simple(a))}–${String(simple(b))}.`,
        );
    }
  }
}

/** Don't outline a tritone between two turning points of the line (book §30.2 rule 6). */
function tritoneCheck(line: CpLine, slots: readonly Sounding[], add: Add): void {
  // Runs of written notes; the line's first and last notes count as turning points too.
  let start = 0;
  while (start < line.length) {
    let end = start;
    while (end < line.length && line[end]) end++;
    const run = line.slice(start, end) as Pitch[];
    const turns: number[] = run.length > 0 ? [0] : [];
    let dir = 0;
    for (let k = 1; k < run.length; k++) {
      const d = motion(run[k - 1] as Pitch, run[k] as Pitch);
      if (d === 0) continue;
      if (dir !== 0 && d !== dir) turns.push(k - 1);
      dir = d;
    }
    // The run's last note ends a span only when the line is finished there.
    if (run.length > 1 && end === line.length) turns.push(run.length - 1);
    for (let t = 1; t < turns.length; t++) {
      const [a, b] = [turns[t - 1] as number, turns[t] as number];
      const i = intervalBetween(run[a] as Pitch, run[b] as Pitch);
      const s = simple(i);
      if ((s === 4 && i.quality === 'A') || (s === 5 && i.quality === 'd')) {
        const bar = slots[start + b]?.bar ?? 0;
        add(
          'cpTritoneOutline',
          bar,
          [start + a, start + b],
          `The line outlines a tritone, ${formatPitch(run[a] as Pitch)} up or down to ${formatPitch(run[b] as Pitch)}, between two turning points (${barName(slots[start + a]?.bar ?? 0)} to ${barName(bar)}).`,
        );
      }
    }
    start = end + 1;
  }
}

/** Errors only. */
export const counterpointErrors = (found: readonly CpViolation[]) =>
  found.filter((v) => v.severity === 'error');

// ── Solving ───────────────────────────────────────────────────────────────────────────────────────

/** The range a counterpoint may use: from the c.f.'s range, up to a 10th beyond it on its side. */
export function cpRange(ex: CpExercise): [number, number] {
  const midis = ex.cf.map(pitchToMidi);
  const [low, high] = [Math.min(...midis), Math.max(...midis)];
  return ex.cfAbove ? [low - 16, high] : [low, high + 16];
}

/** Every allowed note in the counterpoint's range, low to high. */
export function cpCandidates(ex: CpExercise): Pitch[] {
  const [low, high] = cpRange(ex);
  const out: Pitch[] = [];
  for (let octave = 1; octave <= 7; octave++) {
    for (const n of allowedNotes(ex.mode)) {
      const p = { ...n, octave };
      const m = pitchToMidi(p);
      if (m >= low && m <= high) out.push(p);
    }
  }
  return out.sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
}

/**
 * A correct counterpoint, found by a depth-first search slot by slot: each note kept only if the line so far
 * breaks no rule (and, while `strict`, has no warnings), steps tried before leaps in an order `random` shuffles.
 * The line keeps within a 10th, and within a 12th of the c.f. A search that runs too long starts over with a new
 * order (search times have a long tail: many short searches find a line far sooner than one search
 * backtracking all the way; 300 nodes and 40 tries keep the slowest exercise near 0.6 s); after `tries` strict
 * restarts, warnings are allowed. Null when every try gives up.
 */
export function solveCounterpoint(
  ex: CpExercise,
  random: () => number,
  { tries = 40, budget = 300 }: { tries?: number; budget?: number } = {},
): Pitch[] | null {
  const n = slotCount(ex.species, ex.cf.length);
  const candidates = cpCandidates(ex);
  const rhythm = prepared(ex).rhythm.filter((e) => e.slot !== null);
  const bars = ex.cf.length;
  // Errors that a note makes on its own, against the note before it and the c.f. (as checkCounterpoint judges
  // them: a strong-beat dissonance, a repeated note, a leap that isn't allowed). Ruling these out first spares
  // most of the full checks and finds the same line.
  const local = (k: number, p: Pitch, prev: Pitch | null | undefined): boolean => {
    const e = rhythm[k];
    if (!e) return true;
    const strong = ex.species === 4 ? e.beat === 2 || e.bar === bars - 1 : e.beat === 0;
    if (strong && !isConsonant(intervalBetween(p, ex.cf[e.bar] as Pitch))) return false;
    if (!prev) return true;
    if (pitchToMidi(prev) === pitchToMidi(p) && prev.letter === p.letter) return false;
    return allowedMove(prev, p);
  };
  // Third species below the c.f. starts the bar before the last on 7̂ (7̂–5̂–6̂–7̂) and must end it on the raised
  // 7th: start on the raised 7th too, so the bar doesn't have both forms.
  const { own, raised7 } = prepared(ex);
  const natural7 = own[6];
  const avoid =
    ex.species === 3 && ex.cfAbove && raised7 && natural7
      ? { slot: 4 * (bars - 2), note: natural7 }
      : null;
  for (const strict of [true, false]) {
    for (let attempt = 0; attempt < tries; attempt++) {
      let nodes = 0;
      const line: (Pitch | null)[] = Array.from({ length: n }, () => null);
      const ok = () => !checkCounterpoint(ex, line).some((v) => strict || v.severity === 'error');
      const go = (k: number, low: number, high: number): boolean => {
        if (k === n) return true;
        if (++nodes > budget) return false;
        const prev = line[k - 1];
        const cf = pitchToMidi(ex.cf[rhythm[k]?.bar ?? 0] as Pitch);
        const order = candidates
          .filter((p) => {
            const m = pitchToMidi(p);
            if (avoid?.slot === k && samePitchName(avoid.note, p)) return false;
            return Math.max(high, m) - Math.min(low, m) <= 16 && Math.abs(m - cf) <= 19;
          })
          .map((p) => ({
            p,
            w: (prev ? Math.abs(pitchToMidi(p) - pitchToMidi(prev)) : 0) + random() * 4,
          }))
          .sort((x, y) => x.w - y.w);
        for (const { p } of order) {
          if (!local(k, p, prev)) continue;
          line[k] = p;
          if (ok()) {
            const m = pitchToMidi(p);
            if (go(k + 1, Math.min(low, m), Math.max(high, m))) return true;
          }
          line[k] = null;
          if (nodes > budget) return false;
        }
        return false;
      };
      if (go(0, Infinity, -Infinity)) return line as Pitch[];
    }
  }
  return null;
}

// ── Sound ─────────────────────────────────────────────────────────────────────────────────────────

/** Both voices on the audio clock: the c.f. in whole notes, the counterpoint in its rhythm, ties held. */
export function counterpointSound(
  ex: CpExercise,
  line: CpLine,
  quarterSeconds = 0.45,
): { notes: TimedNote[] } {
  const notes: TimedNote[] = ex.cf.map((p, bar) => ({
    midis: [pitchToMidi(p)],
    start: bar * 4 * quarterSeconds,
    length: 4 * quarterSeconds,
  }));
  const events = cpRhythm(ex.species, ex.cf.length);
  events.forEach((e, k) => {
    if (e.slot === null) return;
    const p = line[e.slot];
    if (!p) return;
    // A tied note holds through the next event.
    const held = e.tie ? (events[k + 1]?.length ?? 0) : 0;
    notes.push({
      midis: [pitchToMidi(p)],
      start: (e.bar * 4 + e.beat) * quarterSeconds,
      length: (e.length + held) * quarterSeconds,
    });
  });
  return { notes: notes.sort((a, b) => a.start - b.start) };
}

// ── Notation ──────────────────────────────────────────────────────────────────────────────────────

/** How a note of a counterpoint score is highlighted (the Staff's NoteMark). */
export type CpMark = 'selected' | 'correct' | 'wrong' | 'expected' | 'warning';

/**
 * One part of a score on its own staff: the Staff's StaffLine, kept here so drills and the UI build it alike.
 * Counterpoint uses whole, half and quarter notes; fugue subjects and answers (M7d) also eighths, sixteenths
 * and dots.
 */
export interface CpStaffLine {
  clef: Clef;
  name: string;
  notes: {
    pitch: Pitch | null;
    /** More notes with `pitch`, a chord on one stem (M8c). */
    also?: readonly Pitch[];
    duration: 'w' | 'h' | 'q' | '8' | '16';
    dots?: 1;
    rest?: boolean;
    tie?: boolean;
    mark?: CpMark;
    slot?: number;
    /** A slot not written yet, shown as a cross where the next note goes (M8a: the gap to fill). */
    cursor?: boolean;
    /** Text over and under the note (M8a): an NCT's label, a chord's Roman numeral. */
    above?: string;
    below?: string;
  }[];
}

const average = (ps: readonly Pitch[]) =>
  ps.reduce((sum, p) => sum + pitchToMidi(p), 0) / Math.max(1, ps.length);

/**
 * Clefs for the two parts: the c.f. on treble from middle C up (on average), else bass; a counterpoint above
 * on treble; one below on bass, unless the c.f. sits high enough (G4 up) for both to share the treble.
 */
export function cpClefs(ex: Pick<CpExercise, 'cf' | 'cfAbove'>): { cf: Clef; cp: Clef } {
  const mean = average(ex.cf);
  const cf: Clef = mean >= 60 ? 'treble' : 'bass';
  const cp: Clef = !ex.cfAbove ? 'treble' : mean >= 67 ? 'treble' : 'bass';
  return { cf, cp };
}

const VALUE: Record<number, 'w' | 'h' | 'q'> = { 4: 'w', 2: 'h', 1: 'q' };

/**
 * The two parts as staves, the upper one first: the c.f. in whole notes and the counterpoint in its species'
 * rhythm, each written note carrying its slot (what a click selects) and its mark. A fourth-species note tied
 * over shows the same pitch and mark on both sides of the bar line.
 */
export function cpStaffLines(
  ex: CpExercise,
  line: CpLine,
  marks: readonly (CpMark | undefined)[] = [],
  cfMarks: readonly (CpMark | undefined)[] = [],
): CpStaffLine[] {
  const clefs = cpClefs(ex);
  const cf: CpStaffLine = {
    clef: clefs.cf,
    name: 'Cantus firmus',
    notes: ex.cf.map((pitch, bar) => {
      const mark = cfMarks[bar];
      return { pitch, duration: 'w', ...(mark ? { mark } : {}) };
    }),
  };
  const cp: CpStaffLine = {
    clef: clefs.cp,
    name: 'Counterpoint',
    notes: cpRhythm(ex.species, ex.cf.length).map((e) => {
      const duration = VALUE[e.length] ?? 'w';
      if (e.source === null) return { pitch: null, duration, rest: true };
      const pitch = line[e.source] ?? null;
      const mark = marks[e.source];
      return {
        pitch,
        duration,
        ...(e.tie && pitch ? { tie: true } : {}),
        ...(mark ? { mark } : {}),
        ...(e.slot !== null ? { slot: e.slot } : {}),
      };
    }),
  };
  return ex.cfAbove ? [cf, cp] : [cp, cf];
}

/** A played key spelled in the mode: as one of its notes (raised 6th and 7th included) if it is one. */
export function spellInMode(m: CpMode, midi: number): Pitch {
  const name = allowedNotes(m).find((n) => pitchClass(n) === mod(midi, 12));
  return (name && spellMidiWithLetter(midi, name.letter)) ?? spellMidi(midi, modeKey(m));
}
