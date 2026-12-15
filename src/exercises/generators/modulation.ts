/**
 * Modulation (book ch. 22–23, M6c; DECISIONS.md "M6c decisions"). Two tasks:
 *
 * `related`: closely related keys (§22.3).
 * - read:  a key (and its signature) → which of four keys is closely related to it.
 * - write: "Write the key signature of the dominant of D major" → the signature (KeySignatureEntry).
 *
 * `modulation`: a short modulation through a pivot chord, voiced on the grand staff (engine `pivotChords`,
 * `pivotModulation`). Questions alternate between two asks (`ask`):
 * - read, newKey: it starts in the old key → where does it go? The wrong keys are ones the same pivot chord
 *   could also lead to, so the answer is in the chords after it (§22.5).
 * - read, pivot:  it goes from one key to the other → which chord is the pivot, as numerals in both keys?
 * - hear: a cadence sets up the key, then the modulation → where did it go (the dominant, the relative
 *   minor…)?
 * `pivotKinds` picks diatonic (§22.4), chromatic (§22.6) or enharmonic (ch. 23) pivots. `degrees` names the
 * new keys by their tonic's degree in the old key (closely related keys); with none, an enharmonic drill
 * goes to any key with a pivot of the kinds asked.
 */
import { z } from 'zod';
import type { ChordQuality } from '../../engine/chord';
import {
  allKeys,
  degreeNote,
  formatKey,
  type KeyContext,
  keyId,
  parallelKey,
  parseKeyId,
  sameKey,
  signatureCount,
} from '../../engine/key';
import {
  closelyRelatedKeys,
  isCloselyRelated,
  keyRelation,
  namesChord,
  type Pivot,
  pivotChords,
  pivotModulation,
  pivotText,
} from '../../engine/modulation';
import { CLEFS, type Clef, keySignatureLayout } from '../../engine/notation';
import { type Pitch, pitchClass, pitchToMidi, samePitchName } from '../../engine/pitch';
import { parseProgression, type ProgressionChord, voiceAnalysed } from '../../engine/progression';
import { pick, type Rng, shuffle } from '../framework/rng';
import type {
  Answer,
  CheckResult,
  ChoiceOption,
  Generator,
  Mode,
  Notation,
  Question,
} from '../framework/types';
import { chordLabels, keyCadence, randomKey, romanLabel } from './harmony';
import { judgeSignature } from './keySignature';
import { parseWith } from './shared';

export const modulationParamsSchema = z.strictObject({
  task: z.enum(['related', 'modulation']).default('modulation'),
  keyModes: z
    .array(z.enum(['major', 'minor']))
    .min(1)
    .default(['major', 'minor']),
  maxKeyAccidentals: z.number().int().min(0).max(7).default(3),
  /** New keys by their tonic's degree in the old key (2–7: closely related keys); 1 = the parallel key. */
  degrees: z.array(z.number().int().min(1).max(7)).default([2, 3, 4, 5, 6, 7]),
  /** With `degrees` empty: any new key reachable by a pivot of these kinds. */
  pivotKinds: z
    .array(z.enum(['diatonic', 'chromatic', 'enharmonic']))
    .min(1)
    .default(['diatonic']),
  /**
   * Only pivots of these chord types (enharmonic drills): a dominant seventh or German sixth (`dom7`), a
   * diminished seventh (`dim7`), an augmented triad (`aug`). Empty: any.
   */
  qualities: z.array(z.enum(['dom7', 'dim7', 'aug'])).default([]),
  /** What read questions ask (modulation task). */
  ask: z
    .array(z.enum(['newKey', 'pivot']))
    .min(1)
    .default(['newKey', 'pivot']),
  clefs: z.array(z.enum(CLEFS)).min(1).default(['treble']),
});

export type ModulationParams = z.infer<typeof modulationParamsSchema>;

type Ask = 'related' | 'newKey' | 'pivot' | 'where';

export interface ModulationData {
  ask: Ask;
  from: KeyContext;
  to: KeyContext;
  clef: Clef;
  /** The modulation (modulation task): the pivot, its text in the builder's syntax, and its chords. */
  pivot?: Pivot;
  text?: string;
  chords?: ProgressionChord[];
  voiced?: Pitch[][];
  /** Read and hear: the choices, with the right one's id. */
  options: ChoiceOption[];
  answer: string;
}

const CHOICES = 4;

/** The key on a degree of `from`: closely related (2–7), or the parallel key (1). */
function keyOnDegree(from: KeyContext, degree: number): KeyContext | null {
  if (degree === 1) return parallelKey(from);
  const root = degreeNote(from, degree);
  return closelyRelatedKeys(from).find((k) => samePitchName(k.tonic, root)) ?? null;
}

const playable = (k: KeyContext) => Math.abs(signatureCount(k)) <= 7;

/** "the dominant (V)" for a choice of where it went. */
function relationLabel(from: KeyContext, to: KeyContext): string {
  const r = keyRelation(from, to);
  return `${r.name} (${r.numeral})`;
}

const pivotId = (p: Pivot) => `${p.from.text}=${p.to.text}`;

function pivotOption(from: KeyContext, to: KeyContext, p: Pivot): ChoiceOption {
  return {
    id: pivotId(p),
    label: `${romanLabel(p.from)} = ${romanLabel(p.to)}`,
    longLabel: pivotText(from, to, p),
  };
}

const keyOption = (k: KeyContext): ChoiceOption => ({ id: keyId(k), label: formatKey(k) });

/** Keys the same pivot chord also has a name in (besides `from` and `to`), within the drill's range. */
function otherKeysOfChord(p: Pivot, from: KeyContext, to: KeyContext, max: number): KeyContext[] {
  return [...allKeys('major'), ...allKeys('minor')].filter(
    (k) =>
      !sameKey(k, from) &&
      !sameKey(k, to) &&
      Math.abs(signatureCount(k)) <= max &&
      namesChord(k, p.toChord, p.kind),
  );
}

function generateRelated(
  rng: Rng,
  params: ModulationParams,
  mode: Mode,
): Omit<ModulationData, 'clef'> {
  for (let tries = 0; ; tries++) {
    if (tries > 200) throw new Error('No closely related key fits these settings');
    const from = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
    const degrees = params.degrees.filter((d) => keyOnDegree(from, d) !== null && d !== 1);
    if (degrees.length === 0) continue;
    const to = keyOnDegree(from, pick(rng, degrees)) as KeyContext;
    if (!playable(to)) continue;
    if (mode === 'write') return { ask: 'related', from, to, options: [], answer: keyId(to) };
    // Wrong answers: keys two or three accidentals away, and the parallel key (same tonic, not related).
    const far = [...allKeys('major'), ...allKeys('minor')].filter((k) => {
      const d = Math.abs(signatureCount(k) - signatureCount(from));
      // The parallel key is offered anyway (below), so not again from here.
      return (
        !isCloselyRelated(from, k) &&
        !sameKey(k, from) &&
        !sameKey(k, parallelKey(from)) &&
        d >= 2 &&
        d <= 3
      );
    });
    const wrong = shuffle(rng, [parallelKey(from), ...shuffle(rng, far).slice(0, CHOICES - 2)]);
    const options = shuffle(rng, [to, ...wrong.slice(0, CHOICES - 1)]).map(keyOption);
    return { ask: 'related', from, to, options, answer: keyId(to) };
  }
}

/** The chord qualities of the drill's pivot types (V7 sounds as Ger+6). */
function chordQualities(types: readonly ('dom7' | 'dim7' | 'aug')[]): ChordQuality[] {
  return types.flatMap((t): ChordQuality[] => (t === 'dom7' ? ['dom7', 'ger6'] : [t]));
}

/** The pivot's chord type: V7 and Ger+6 are the same sound. */
function qualityOf(p: Pivot): string {
  const q = p.toChord.quality;
  return q === 'ger6' || q === 'enGer6' ? 'dom7' : q;
}

/** A key pair and a pivot between them, by the drill's degrees or pivot kinds. */
function pickModulation(rng: Rng, params: ModulationParams) {
  for (let tries = 0; tries < 300; tries++) {
    const from = randomKey(rng, params.keyModes, params.maxKeyAccidentals);
    let to: KeyContext | null;
    if (params.degrees.length > 0) {
      to = keyOnDegree(from, pick(rng, params.degrees));
    } else {
      const keys = [...allKeys('major'), ...allKeys('minor')].filter(
        (k) => !sameKey(k, from) && Math.abs(signatureCount(k)) <= params.maxKeyAccidentals + 2,
      );
      to = pick(rng, keys);
    }
    if (!to || !playable(to)) continue;
    const pivots = pivotChords(from, to, {
      enharmonic: params.pivotKinds.includes('enharmonic'),
      ...(params.qualities.length > 0 ? { qualities: chordQualities(params.qualities) } : {}),
    }).filter(
      (p) =>
        params.pivotKinds.includes(p.kind) &&
        (params.qualities.length === 0 ||
          (params.qualities as readonly string[]).includes(qualityOf(p))),
    );
    if (pivots.length === 0) continue;
    // The best few pivots of the kinds asked (pre-dominants of the new key first).
    const pivot = pick(rng, pivots.slice(0, 3));
    return { from, to, pivot, pivots };
  }
  throw new Error('No modulation fits these settings');
}

function generateModulation(
  rng: Rng,
  params: ModulationParams,
  mode: Mode,
): Omit<ModulationData, 'clef'> {
  const { from, to, pivot, pivots } = pickModulation(rng, params);
  const text = pivotModulation(from, to, pivot);
  const parsed = parseProgression(text, from);
  if (!parsed.ok) throw new Error(`${text}: ${parsed.error}`);
  const voiced = voiceAnalysed(parsed.chords);
  const base = { from, to, pivot, text, chords: parsed.chords, voiced };

  if (mode === 'hear') {
    const keys = params.degrees
      .map((d) => keyOnDegree(from, d))
      .filter((k): k is KeyContext => k !== null && !sameKey(k, to));
    const options = [to, ...shuffle(rng, keys).slice(0, CHOICES - 1)]
      .sort(
        (a, b) =>
          params.degrees.indexOf(degreeOf(from, a)) - params.degrees.indexOf(degreeOf(from, b)),
      )
      .map((k) => ({ id: keyId(k), label: relationLabel(from, k) }));
    return { ...base, ask: 'where', options, answer: keyId(to) };
  }
  // A pivot question needs another pivot to offer against it.
  const ask = pivots.length > 1 ? pick(rng, params.ask) : 'newKey';
  if (ask === 'pivot') {
    const others = shuffle(
      rng,
      pivots.filter((p) => p !== pivot && pivotId(p) !== pivotId(pivot)),
    ).slice(0, CHOICES - 1);
    const options = shuffle(rng, [pivot, ...others]).map((p) => pivotOption(from, to, p));
    return { ...base, ask: 'pivot', options, answer: pivotId(pivot) };
  }
  const max = params.maxKeyAccidentals + 2;
  const sameChord = otherKeysOfChord(pivot, from, to, max);
  const related = closelyRelatedKeys(from).filter(
    (k) => !sameKey(k, to) && !sameChord.some((s) => sameKey(s, k)),
  );
  // One key per sound: d♯ minor and e♭ minor are the same key written two ways, so only one is offered.
  const keys: KeyContext[] = [to];
  for (const k of [...shuffle(rng, sameChord), ...shuffle(rng, related)]) {
    if (keys.length < CHOICES && !keys.some((o) => sameSound(o, k))) keys.push(k);
  }
  const options = shuffle(rng, keys).map(keyOption);
  return { ...base, ask: 'newKey', options, answer: keyId(to) };
}

/** Enharmonically equal keys (D♯ minor and E♭ minor). */
const sameSound = (a: KeyContext, b: KeyContext) =>
  a.mode === b.mode && pitchClass(a.tonic) === pitchClass(b.tonic);

/** The degree a key's tonic sits on in `from` (1 for the parallel key). */
function degreeOf(from: KeyContext, k: KeyContext): number {
  for (let d = 1; d <= 7; d++) if (samePitchName(degreeNote(from, d), k.tonic)) return d;
  return 0;
}

function generate(rng: Rng, params: ModulationParams, mode: Mode): Question<ModulationData> {
  const partial =
    params.task === 'related'
      ? generateRelated(rng, params, mode)
      : generateModulation(rng, params, mode);
  const data: ModulationData = { ...partial, clef: pick(rng, params.clefs) };
  return {
    id: `${keyId(data.from)}-${keyId(data.to)}-${data.ask}-${data.pivot ? pivotId(data.pivot) : data.clef}-${mode}`,
    generator: modulationGenerator.id,
    mode,
    prompt: promptFor(data),
    input:
      mode === 'write'
        ? { kind: 'keySignature', clef: data.clef, maxAccidentals: 7 }
        : { kind: 'choice', options: data.options },
    data,
  };
}

/** The modulation on the grand staff, in the old key's signature. */
function modulationStaff(d: ModulationData): Notation {
  return {
    clef: 'grand',
    keySignature: d.from,
    columns: (d.voiced ?? []).map((c) => ({ notes: c.map((pitch) => ({ pitch })) })),
  };
}

/** Labels for the pivot question: every chord's numeral but the pivot's. */
function hiddenPivotLabels(d: ModulationData): string {
  return (d.chords ?? []).map((c) => (c.pivot ? '?' : romanLabel(c.analysis))).join(' – ');
}

function promptFor(d: ModulationData): Question['prompt'] {
  const from = formatKey(d.from);
  const to = formatKey(d.to);
  switch (d.ask) {
    case 'related':
      return d.options.length === 0
        ? {
            text: `Write the key signature of ${keyRelation(d.from, d.to).name} of ${from} (${d.clef} clef).`,
          }
        : {
            text: `Which key is closely related to ${from}?`,
            staff: { clef: d.clef, keySignature: d.from, columns: [] },
          };
    case 'newKey':
      return {
        text: `This starts in ${from}. Which key does it modulate to?`,
        staff: modulationStaff(d),
        audio: playSteps(d),
      };
    case 'pivot':
      return {
        text: `This modulates from ${from} to ${to}: ${hiddenPivotLabels(d)}. Which chord is the pivot, as numerals in both keys?`,
        staff: modulationStaff(d),
        audio: playSteps(d),
      };
    case 'where':
      return {
        text: 'The cadence sets up the key. Then the music modulates: where does it go?',
        context: keyCadence(d.from),
        audio: playSteps(d),
      };
  }
}

const playSteps = (d: ModulationData) => (d.voiced ?? []).map((c) => c.map(pitchToMidi));

/** Why the answer is right: the pivot and what confirms the new key. */
function explain(d: ModulationData): string {
  const relation = keyRelation(d.from, d.to);
  const where = `${formatKey(d.to)} is ${relation.name} (${relation.numeral}) of ${formatKey(d.from)}${isCloselyRelated(d.from, d.to) ? ', a closely related key' : ''}.`;
  if (!d.pivot || !d.chords) return where;
  const after = d.chords.slice(d.chords.findIndex((c) => c.pivot) + 1);
  const dominant = after.find((c) => c.analysis.degree === 5 && c.analysis.applied === undefined);
  const confirm = dominant
    ? ` Then ${romanLabel(dominant.analysis)} (${dominant.chord.symbol}) and ${romanLabel((after.at(-1) as ProgressionChord).analysis)} confirm ${formatKey(d.to)}.`
    : '';
  return `${where} The pivot: ${pivotText(d.from, d.to, d.pivot)}.${confirm} Written out: ${d.text ?? ''}.`;
}

function feedbackStaff(d: ModulationData): Notation {
  if (!d.voiced) {
    return { clef: d.clef, keySignature: d.to, columns: [] };
  }
  return modulationStaff(d);
}

function result(d: ModulationData, correct: boolean, message: string, given?: string): CheckResult {
  const labels = d.chords ? chordLabels(d.chords) : [];
  const r: CheckResult = {
    correct,
    feedback: {
      message:
        labels.length > 0
          ? `${message} (${labels.map((l) => l.replace('\n', ' = ')).join(' – ')})`
          : message,
      answer: feedbackStaff(d),
      audio: playSteps(d),
      ...(d.ask === 'where' ? { context: keyCadence(d.from) } : {}),
    },
  };
  if (!correct && given) {
    r.confusion = {
      topic: 'modulation',
      expected: optionLabel(d, d.answer),
      given: optionLabel(d, given),
    };
  }
  return r;
}

const optionLabel = (d: ModulationData, id: string) =>
  d.options.find((o) => o.id === id)?.label ?? id;

function checkChoice(d: ModulationData, id: string): CheckResult {
  const why = explain(d);
  if (id === d.answer) return result(d, true, `Yes: ${optionLabel(d, id)}. ${why}`);
  const wrong = `It's ${optionLabel(d, d.answer)}, not ${optionLabel(d, id)}.`;
  let hint: string;
  if (d.ask === 'related') {
    const guess = parseKeyId(id);
    hint = sameKey(guess, parallelKey(d.from))
      ? ` The parallel key shares the tonic, but its signature is three accidentals away.`
      : ` Closely related keys have signatures one accidental away at most: the keys of the major and minor triads of ${formatKey(d.from)}.`;
  } else if (d.ask === 'newKey') {
    hint =
      ' Look at the end: the accidentals of the new key and its cadence (often V⁷–I) tell where it went.';
  } else if (d.ask === 'pivot') {
    hint =
      ' The pivot is the last chord with a name in both keys, just before the new key’s accidentals appear.';
  } else {
    hint = ' Sing the new tonic at the end, then compare it with the first key’s.';
  }
  return result(d, false, `${wrong}${hint} ${why}`, id);
}

function check(q: Question<ModulationData>, answer: Answer): CheckResult {
  const d = q.data;
  switch (answer.kind) {
    case 'choice':
      return checkChoice(d, answer.id);
    case 'keySignature': {
      const { correct, message, summary } = judgeSignature(d.to, d.clef, answer.accidentals);
      const r: CheckResult = {
        correct,
        feedback: {
          message: `${formatKey(d.to)} is ${keyRelation(d.from, d.to).name} of ${formatKey(d.from)}. ${message}`,
          answer: { clef: d.clef, keySignature: d.to, columns: [] },
          audio: [],
        },
      };
      if (!correct) {
        r.confusion = { topic: 'modulation', expected: formatKey(d.to), given: summary };
      }
      return r;
    }
    default:
      throw new Error(`Modulation questions don't take ${answer.kind} answers`);
  }
}

function solve(q: Question<ModulationData>): Answer {
  const d = q.data;
  if (q.input.kind === 'keySignature') {
    return {
      kind: 'keySignature',
      accidentals: keySignatureLayout(d.to, d.clef).map(({ position, accidental }) => ({
        position,
        accidental,
      })),
    };
  }
  return { kind: 'choice', id: d.answer };
}

export const modulationGenerator: Generator<ModulationParams, ModulationData> = {
  id: 'modulation',
  modes: ['read', 'write', 'hear'],
  parse: (params) => parseWith(modulationParamsSchema, params),
  generate,
  check,
  solve,
};
