/**
 * Runs the book fixtures in tests/fixtures/book/ (PLAN §9 M1: tests first, from the book's practice
 * exercises and Appendix A answers). Each fixture file says where its cases come from; cases marked
 * `derived` or `keyInferred` have one part worked out by us because the book shows it only as notation.
 */
import { identifyChord, parseChordSymbol, voiceChord } from './chord';
import { formatInterval, parseInterval } from './interval';
import {
  formatKey,
  key,
  keyFromDegree,
  keyFromSignature,
  keyLabel,
  parseKeyLabel,
  sameKey,
  signatureCount,
  type Mode,
} from './key';
import { PIANO_HIGHEST, PIANO_LOWEST } from './midi';
import {
  formatPitch,
  formatPitchName,
  parsePitch,
  parsePitchName,
  pitchClass,
  pitchToMidi,
  type Pitch,
  type PitchName,
} from './pitch';
import {
  durationTicks,
  eventsTicks,
  meterName,
  meterOf,
  parseRhythm,
  parseTimeSignature,
  singleValue,
} from './rhythm';
import { realizeFigures } from './figuredBass';
import { usualScales } from './chordScale';
import { acceptsSpelling, memberName, parseJazzSymbol } from './jazz';
import { chromaticMediants, closelyRelatedKeys, pivotChords } from './modulation';
import { circleOfFifths, harmonicFunction, parseProgression } from './progression';
import { parseRoman, romanNumeral, secondaryReadings } from './roman';
import { scale, type ScaleType } from './scale';
import { makePolychord, readStack } from './sonority';
import {
  formatOperation,
  formatPrime,
  formatSet,
  formatVector,
  intervalVector,
  normalForm,
  operateOnSet,
  operationsBetween,
  setClassOf,
} from './setTheory';

import { rowForm, type RowKind, rowMatrix } from './toneRow';

interface Case {
  ref: string;
  kind: string;
  [field: string]: unknown;
}
interface Fixture {
  chapter: number;
  url: string;
  cases: Case[];
}

const fixtures = Object.values(
  import.meta.glob<Fixture>('../../tests/fixtures/book/*.json', { eager: true, import: 'default' }),
);

const str = (c: Case, field: string) => c[field] as string;
const strs = (c: Case, field: string) => c[field] as string[];

/** Stack note names upward from octave 4 ("lowest to highest", as the book lists them). */
function stack(names: readonly string[]): Pitch[] {
  const out: Pitch[] = [];
  for (const name of names) {
    const previous = out[out.length - 1];
    let p: Pitch = { ...parsePitchName(name), octave: previous ? previous.octave : 4 };
    while (previous && pitchToMidi(p) <= pitchToMidi(previous)) p = { ...p, octave: p.octave + 1 };
    out.push(p);
  }
  return out;
}

const checks: Record<string, (c: Case) => void> = {
  register(c) {
    const p = parsePitch(str(c, 'pitch'));
    expect(formatPitch(p)).toBe(str(c, 'pitch'));
    expect(pitchToMidi(p)).toBeGreaterThanOrEqual(PIANO_LOWEST);
    expect(pitchToMidi(p)).toBeLessThanOrEqual(PIANO_HIGHEST);
  },
  enharmonicPair(c) {
    const [a, b] = strs(c, 'notes').map(parsePitchName);
    expect(a && b && pitchClass(a)).toBe(b && pitchClass(b));
  },
  scale(c) {
    const notes = scale(parsePitchName(str(c, 'tonic')), str(c, 'type') as ScaleType).map((p) =>
      formatPitch(p).replace(/-?\d+$/, ''),
    );
    expect(notes).toEqual(strs(c, 'notes'));
  },
  keyRoundTrip(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    const count = signatureCount(k);
    expect(Math.abs(count)).toBeLessThanOrEqual(7);
    expect(formatKey(keyFromSignature(count, k.mode))).toBe(formatKey(k));
  },
  keyFromDegree(c) {
    const mode = str(c, 'mode') as Mode;
    const found = keyFromDegree(parsePitchName(str(c, 'note')), str(c, 'degree'), mode);
    expect(formatKey(found)).toBe(formatKey(key(str(c, 'answer'), mode)));
  },
  intervalName(c) {
    expect(formatInterval(parseInterval(str(c, 'name')))).toBe(str(c, 'name'));
  },
  symbolRoundTrip(c) {
    const chord = parseChordSymbol(str(c, 'symbol'));
    const [best] = identifyChord(voiceChord(chord, 4));
    expect(best?.symbol).toBe(chord.symbol);
  },
  notesToSymbol(c) {
    const [best] = identifyChord(stack(strs(c, 'notes')));
    expect(best?.symbol).toBe(parseChordSymbol(str(c, 'symbol')).symbol);
  },
  roman(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    const chord = parseChordSymbol(str(c, 'symbol'));
    expect(romanNumeral(chord, k)?.text).toBe(str(c, 'roman'));
    // The Live Namer path: the same chord played on a keyboard (MIDI, no spelling) in that key.
    const [played] = identifyChord(voiceChord(chord, 3).map(pitchToMidi), k);
    // A symmetric chord played (no spelling) may be read from another root: `playedRoman` says which.
    if (c.playedRoman) {
      expect(played && romanNumeral(played, k)?.text).toBe(str(c, 'playedRoman'));
      return;
    }
    expect(played?.symbol).toBe(chord.symbol);
    expect(played && romanNumeral(played, k)?.text).toBe(str(c, 'roman'));
  },
  // Written notes (bass first) and a key → the numeral: for chords whose lead-sheet symbol stands for other
  // notes (an It+6 written G♭–B♭–E is "G♭7" in the book). The same notes played (MIDI) read the same way.
  notesToRoman(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    const pitches = stack(strs(c, 'notes'));
    const [best] = identifyChord(pitches, k);
    expect(best && romanNumeral(best, k)?.text).toBe(str(c, 'roman'));
    const [played] = identifyChord(pitches.map(pitchToMidi), k);
    expect(played && romanNumeral(played, k)?.text).toBe(str(c, 'roman'));
  },
  romanToNotes(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    const chord = parseRoman(str(c, 'roman'), k);
    const notes = strs(c, 'notes');
    expect(chord && formatPitchName(chord.bass)).toBe(notes[0]);
    expect(chord?.tones.map(formatPitchName).sort()).toEqual([...notes].sort());
    // And back: the chord's numeral is the one we started from (or, for a chord that is also diatonic,
    // one of its secondary readings).
    if (c.secondaryOnly) {
      expect(chord && secondaryReadings(chord, k).map((a) => a.text)).toContain(str(c, 'roman'));
    } else {
      expect(chord && romanNumeral(chord, k)?.text).toBe(str(c, 'roman'));
    }
  },
  circleOfFifths(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    expect(circleOfFifths(k).map((chord) => romanNumeral(chord, k)?.text)).toEqual(
      strs(c, 'romans'),
    );
  },
  function(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    const chord = parseRoman(str(c, 'roman'), k);
    const analysis = chord && romanNumeral(chord, k);
    expect(analysis && harmonicFunction(analysis)).toBe(str(c, 'function'));
  },
  figures(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    const notes = realizeFigures(parsePitchName(str(c, 'bass')), str(c, 'figures'), k);
    expect(notes?.map(formatPitchName)).toEqual(strs(c, 'notes'));
  },
  meter(c) {
    const meter = meterOf(parseTimeSignature(str(c, 'timeSignature')));
    expect(meter && meterName(meter)).toBe(str(c, 'meter'));
  },
  closelyRelated(c) {
    const k = key(str(c, 'key'), str(c, 'mode') as Mode);
    expect(closelyRelatedKeys(k).map((r) => keyLabel(r).replace(':', ''))).toEqual(strs(c, 'keys'));
  },
  chromaticMediants(c) {
    const chord = parseChordSymbol(str(c, 'chord'));
    const quality = chord.quality === 'min' ? 'min' : 'maj';
    const got = chromaticMediants(chord.root, quality).map((m) => m.symbol);
    expect([...got].sort()).toEqual([...strs(c, 'mediants')].sort());
  },
  modulation(c) {
    const from = key(str(c, 'key'), str(c, 'mode') as Mode);
    const to = parseKeyLabel(str(c, 'newKey'));
    const parsed = parseProgression(str(c, 'progression'), from);
    if (!parsed.ok) throw new Error(parsed.error);
    const pcs = (tones: readonly PitchName[]) =>
      [...new Set(tones.map(pitchClass))].sort((a, b) => a - b);
    expect(parsed.chords.map((ch) => [pcs(ch.chord.tones), pitchClass(ch.chord.bass)])).toEqual(
      strs(c, 'symbols').map((s) => {
        const b = parseChordSymbol(s);
        return [pcs(b.tones), pitchClass(b.bass)];
      }),
    );
    const last = parsed.chords.at(-1);
    expect(to && last && sameKey(last.key, to)).toBe(true);
    // The book's pivot is among the pivot chords the finder lists for these keys.
    const pivot = parsed.chords.find((ch) => ch.pivot);
    expect(pivot).toBeDefined();
    if (!pivot || !to) return;
    expect(
      pivotChords(from, to).some(
        (p) => pcs(p.toChord.tones).join() === pcs(pivot.chord.tones).join(),
      ),
    ).toBe(true);
  },
  valueSum(c) {
    const [answer] = parseRhythm(str(c, 'answer'));
    const sum = eventsTicks(parseRhythm(str(c, 'values')));
    expect(answer && durationTicks(answer.duration)).toBe(sum);
    expect(singleValue(sum)).toEqual(answer?.duration);
  },
  /** The scales the book gives for a chord (§31.10), in its order. */
  chordScale(c) {
    expect(usualScales(parseJazzSymbol(str(c, 'symbol')))).toEqual(strs(c, 'scales'));
  },
  stack(c) {
    const read = readStack(strs(c, 'notes').map(parsePitch));
    expect(read).toEqual({ kind: str(c, 'stack'), all: true });
  },
  polychord(c) {
    const p = makePolychord(str(c, 'upper'), str(c, 'lower'));
    expect(p.upperNotes.map(formatPitchName)).toEqual(strs(c, 'upperNotes'));
    expect(p.lowerNotes.map(formatPitchName)).toEqual(strs(c, 'lowerNotes'));
  },
  /** A jazz symbol and its notes as the book prints them (ch. 31); a perfect 5th may be left out. */
  jazz(c) {
    const chord = parseJazzSymbol(str(c, 'symbol'));
    expect(chord.symbol).toBe(str(c, 'symbol'));
    const used = strs(c, 'notes').map((n) =>
      chord.members.findIndex((_m, i) => acceptsSpelling(chord, i, parsePitchName(n))),
    );
    expect(used).not.toContain(-1);
    const left = chord.members.filter((_m, i) => !used.includes(i)).map(memberName);
    expect(left.every((m) => m === '5')).toBe(true);
  },
  /** Notes as printed, and whichever of its forms and numbers the book gives (ch. 33). */
  pcSet(c) {
    const pcs = strs(c, 'notes').map((n) => pitchClass(parsePitchName(n)));
    const found = setClassOf(pcs);
    const forms = {
      normal: formatSet(normalForm(pcs)),
      prime: formatPrime(found?.prime ?? []),
      forte: found?.forte,
      vector: formatVector(intervalVector(pcs)),
    };
    for (const [field, value] of Object.entries(forms))
      if (field in c) expect(value, field).toBe(str(c, field));
  },
  /** A printed matrix: every line by its P label, every column by its I label (ch. 34). */
  rowMatrix(c) {
    const toPcs = (names: string[]) => names.map((n) => pitchClass(parsePitchName(n)));
    const row = toPcs(strs(c, 'row'));
    const lines = Object.entries(c.lines as Record<string, string[]>);
    const named = (label: string) => {
      const [, kind = '', n = ''] = /^(RI|[PIR])(\d+)$/.exec(label) ?? [];
      return rowForm(row, { kind: kind as RowKind, n: Number(n) });
    };
    for (const [label, names] of lines) expect(toPcs(names), label).toEqual(named(label));
    strs(c, 'columns').forEach((label, i) => {
      expect(rowMatrix(row).map((l) => l[i])).toEqual(named(label));
    });
    const printed = lines
      .map(([, names]) => toPcs(names))
      .sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
    expect([...rowMatrix(row)].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0))).toEqual(printed);
  },
  setOperation(c) {
    const from = c.from as number[];
    const to = c.to as number[];
    const op = operationsBetween(from, to).find((o) => formatOperation(o) === str(c, 'op'));
    expect(op, str(c, 'op')).toBeDefined();
    if (op) expect(operateOnSet(from, op)).toEqual(to);
  },
};

describe.each(fixtures.map((f) => [f.chapter, f] as const))(
  'book chapter %i',
  (_chapter, fixture) => {
    it.each(fixture.cases.map((c) => [`${c.ref} ${c.kind}`, c] as const))('%s', (_name, c) => {
      const check = checks[c.kind];
      if (!check) throw new Error(`Unknown fixture kind ${c.kind} in ${fixture.url}`);
      check(c);
    });
  },
);
