/**
 * Non-chord tones in four-part writing (M7b, book ch. 28): a voice may split its beat into two eighths, one a
 * chord tone and one a non-chord tone (NCT). The chord tones stay the progression's four voices (what the
 * voice-leading checker reads as chords); the NCT is an `Embellishment` beside them.
 *
 * An NCT before its chord tone, on the beat, is a suspension, retardation or appoggiatura (or an accented
 * passing or neighbour tone); one after it, on the "and", is a passing tone, neighbour, anticipation or escape
 * tone. What it is follows from its shape: the note it comes from and the note it goes to (`classifyNct`). The
 * double neighbour needs more than two notes in a beat, so it can't be written here (DECISIONS "M7b
 * decisions").
 *
 * `nctOptions` lists what can be added to one voice of one chord, with the pitch each would be: the four-part
 * entry's "pick and place" menu.
 */
import { type KeyContext, degreeOfLetter, signatureAccidental, signatureCount } from './key';
import {
  letterAt,
  letterIndex,
  MAX_ACCIDENTAL,
  type Pitch,
  pitchClass,
  pitchToMidi,
  type PitchName,
  staffStep,
} from './pitch';

export type NctKind =
  | 'passing'
  | 'chromaticPassing'
  | 'neighbor'
  | 'anticipation'
  | 'escape'
  | 'suspension'
  | 'retardation'
  | 'appoggiatura';

export const NCT_NAMES: Readonly<Record<NctKind, string>> = {
  passing: 'passing tone',
  chromaticPassing: 'chromatic passing tone',
  neighbor: 'neighbour tone',
  anticipation: 'anticipation',
  escape: 'escape tone',
  suspension: 'suspension',
  retardation: 'retardation',
  appoggiatura: 'appoggiatura',
};

/** A voice's non-chord tone in one chord: on the beat (before the chord tone) or on the "and" (after it). */
export interface Embellishment {
  pitch: Pitch;
  onBeat: boolean;
}

/** One chord's non-chord tones, by voice, bass first; null where a voice sings just its chord tone. */
export type ChordEmbellishments = readonly (Embellishment | null | undefined)[];

/** The notes a voice sings in one beat, in order: its chord tone, or two eighths. */
export function beatNotes(chordTone: Pitch, e: Embellishment | null | undefined): Pitch[] {
  if (!e) return [chordTone];
  return e.onBeat ? [e.pitch, chordTone] : [chordTone, e.pitch];
}

const midi = pitchToMidi;
const letters = (a: Pitch, b: Pitch) => staffStep(b) - staffStep(a);
const semis = (a: Pitch, b: Pitch) => midi(b) - midi(a);

/** A diatonic step: to the next letter, one or two semitones. */
function isStep(a: Pitch, b: Pitch): boolean {
  const l = letters(a, b);
  const s = semis(a, b);
  return Math.abs(l) === 1 && Math.abs(s) >= 1 && Math.abs(s) <= 2 && Math.sign(l) === Math.sign(s);
}

/** A chromatic half step: the same letter, one semitone (C to C♯). */
function isChromatic(a: Pitch, b: Pitch): boolean {
  return letters(a, b) === 0 && Math.abs(semis(a, b)) === 1;
}

const isLeap = (a: Pitch, b: Pitch) => Math.abs(letters(a, b)) >= 2;
const dir = (a: Pitch, b: Pitch) => Math.sign(semis(a, b));

/**
 * What a non-chord tone is, from the note before it and the note after it (book §10, §28.3). `before` is the
 * note the voice sang last (an NCT on the beat comes from the chord before); `after` the next one (an NCT on
 * the "and" goes to the next chord). Null when it is none of them, or has no note to come from or go to.
 */
export function classifyNct(
  nct: Embellishment,
  chordTone: Pitch,
  before: Pitch | undefined,
  after: Pitch | undefined,
): NctKind | null {
  const n = nct.pitch;
  const [a, b] = nct.onBeat ? [before, chordTone] : [chordTone, after];
  if (!a || !b) return null;
  const stepIn = isStep(a, n);
  const stepOut = isStep(n, b);
  if (nct.onBeat) {
    if (midi(a) === midi(n) && letters(a, n) === 0 && stepOut)
      return dir(n, b) < 0 ? 'suspension' : 'retardation';
    if (isLeap(a, n) && stepOut && dir(a, n) !== dir(n, b)) return 'appoggiatura';
  } else {
    if (midi(n) === midi(b) && letters(n, b) === 0 && (stepIn || isChromatic(a, n)))
      return 'anticipation';
    if (stepIn && isLeap(n, b) && dir(a, n) !== dir(n, b)) return 'escape';
  }
  // Passing and neighbour tones, unaccented on the "and" or accented on the beat.
  if (stepIn && stepOut && dir(a, n) === dir(n, b)) return 'passing';
  if (((isChromatic(a, n) && stepOut) || (stepIn && isChromatic(n, b))) && dir(a, n) === dir(n, b))
    return 'chromaticPassing';
  if (stepIn && midi(a) === midi(b) && letters(a, b) === 0) return 'neighbor';
  return null;
}

/**
 * The note a step above or below `from` (the next letter), spelled to fit: the key's note for that letter
 * first, then, in minor, the raised 6̂ or 7̂ when the line rises; then one semitone either way. `fits` says
 * whether a spelling works (a step from `from`, and on to where the line goes).
 */
function stepNote(
  from: Pitch,
  direction: 1 | -1,
  key: KeyContext,
  fits: (p: Pitch) => boolean,
  rising: boolean,
): Pitch | null {
  const index = letterIndex(from.letter) + direction;
  const letter = letterAt(index);
  const octave = from.octave + Math.floor(index / 7);
  const sig = signatureAccidental(signatureCount(key), letter);
  const degree = degreeOfLetter(key, letter);
  const raisedFirst = key.mode === 'minor' && rising && (degree === 6 || degree === 7);
  const order = raisedFirst ? [sig + 1, sig, sig - 1] : [sig, sig + 1, sig - 1];
  for (const accidental of order) {
    if (Math.abs(accidental) > MAX_ACCIDENTAL) continue;
    const p: Pitch = { letter, accidental, octave };
    if (isStep(from, p) && fits(p)) return p;
  }
  return null;
}

/** One choice in the "add a non-chord tone" menu. */
export interface NctOption {
  /** Unique within one menu: the kind, or the kind and its direction (upper and lower neighbour). */
  id: string;
  kind: NctKind;
  label: string;
  embellishment: Embellishment;
}

/** The voice's notes around one chord, to work out what fits. */
export interface NctContext {
  /** The voice's chord tone here. */
  here: Pitch;
  /** The chord tones of the chord, for telling a chord tone from an NCT. */
  chordTones: readonly PitchName[];
  /** The voice's chord tone in the chord before, if that beat had no NCT after it (a suspension's preparation). */
  before?: Pitch;
  /** The voice's chord tone in the next chord, if that beat has no NCT before it. */
  after?: Pitch;
}

/**
 * Every non-chord tone that fits one voice of one chord, with its pitch (book §28.3's list). A choice whose
 * note would be a chord tone isn't offered: it wouldn't be a non-chord tone.
 */
export function nctOptions(c: NctContext, key: KeyContext): NctOption[] {
  const out: NctOption[] = [];
  const { here, before, after } = c;
  const inChord = (p: Pitch) => c.chordTones.some((t) => pitchClass(t) === pitchClass(p));
  const add = (id: string, kind: NctKind, label: string, pitch: Pitch | null, onBeat: boolean) => {
    if (!pitch || inChord(pitch)) return;
    const e: Embellishment = { pitch, onBeat };
    if (classifyNct(e, here, before, after) !== kind) return;
    out.push({ id, kind, label, embellishment: e });
  };
  if (after) {
    const up = semis(here, after) > 0;
    const l = letters(here, after);
    // A 3rd: fill it with a passing tone.
    if (Math.abs(l) === 2) {
      const d = l > 0 ? 1 : -1;
      add(
        'passing',
        'passing',
        'Passing tone',
        stepNote(here, d, key, (p) => isStep(p, after), up),
        false,
      );
    }
    // A whole step: a chromatic passing tone, the lower note raised going up (C–C♯–D), the upper lowered
    // going down (D–D♭–C).
    if (Math.abs(l) === 1 && Math.abs(semis(here, after)) === 2) {
      const accidental = here.accidental + (up ? 1 : -1);
      if (Math.abs(accidental) <= MAX_ACCIDENTAL)
        add(
          'chromaticPassing',
          'chromaticPassing',
          'Chromatic passing tone',
          { ...here, accidental },
          false,
        );
    }
    // The same note again: an upper or lower neighbour, spelled as the line comes back.
    if (midi(here) === midi(after)) {
      add(
        'upperNeighbor',
        'neighbor',
        'Upper neighbour',
        stepNote(here, 1, key, () => true, false),
        false,
      );
      add(
        'lowerNeighbor',
        'neighbor',
        'Lower neighbour',
        stepNote(here, -1, key, () => true, true),
        false,
      );
    }
    // A step: anticipate the next note, or step the other way and leap to it (an escape tone).
    if (isStep(here, after)) {
      add('anticipation', 'anticipation', 'Anticipation', { ...after }, false);
      add(
        'escape',
        'escape',
        'Escape tone',
        stepNote(here, up ? -1 : 1, key, (p) => isLeap(p, after), !up),
        false,
      );
    }
  }
  if (before) {
    // A step from the chord before: hold that note into this beat and resolve it (suspension down,
    // retardation up).
    if (isStep(before, here)) {
      const kind = semis(before, here) < 0 ? 'suspension' : 'retardation';
      add(kind, kind, kind === 'suspension' ? 'Suspension' : 'Retardation', { ...before }, true);
    }
    // A step up or a 3rd: leap one step past the note on the beat, then fall back to it (an appoggiatura).
    const l = letters(before, here);
    if ((l === 1 && semis(before, here) > 0) || Math.abs(l) === 2) {
      const d = l > 0 ? 1 : -1;
      add(
        'appoggiatura',
        'appoggiatura',
        'Appoggiatura',
        stepNote(here, d, key, (p) => isLeap(before, p), d < 0),
        true,
      );
    }
  }
  return out;
}

/** A note to play, in seconds from the start (the shape `AudioService.playTimed` and `TimedSound` take). */
export interface SoundingNote {
  midis: number[];
  start: number;
  length: number;
}

/**
 * Four parts with their non-chord tones as sound: each voice its own line, a beat per chord, split into two
 * eighths where a voice has an NCT. A suspension isn't struck again: the held note just lasts longer.
 */
export function choraleSound(
  chords: readonly { voices: readonly (Pitch | null)[]; ncts?: ChordEmbellishments }[],
  beatSeconds = 0.9,
): SoundingNote[] {
  const out: SoundingNote[] = [];
  for (let k = 0; k < 4; k++) {
    let last: SoundingNote | null = null;
    chords.forEach((c, i) => {
      const chordTone = c.voices[k];
      if (!chordTone) {
        last = null;
        return;
      }
      const e = c.ncts?.[k];
      const notes = beatNotes(chordTone, e);
      const each = beatSeconds / notes.length;
      notes.forEach((p, n) => {
        const m = midi(p);
        const held = n === 0 && e?.onBeat && last !== null && last.midis[0] === m;
        if (held && last) {
          last.length += each;
          return;
        }
        const note: SoundingNote = { midis: [m], start: i * beatSeconds + n * each, length: each };
        out.push(note);
        last = note;
      });
    });
  }
  return out.sort((x, y) => x.start - y.start);
}
