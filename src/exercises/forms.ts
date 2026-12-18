/**
 * Pieces in binary, ternary, sonata and rondo forms (book ch. 24–25, M8d), built from the phrase openings and
 * endings of `content/phrases.ts` (M8b), each in a key of its own. Used by the form drills
 * (`generators/smallForm.ts`, `generators/largeForm.ts`) and the lesson widget `FormPiece`, so they always agree.
 *
 * A piece is written as sections separated by `|`. A section is a theme letter (A, B, C; Dev for a development;
 * T, K or R for a transition, closing or retransition, which the large forms don't count), an optional name after
 * `=`, `::` if it's repeated or `:` if not, then its phrases:
 *
 *     A=Minuet:: step-down/hc-plain step-down/pac-passing@V | B:: long-short@V/hc-third step-down/pac-passing
 *
 * A phrase is "opening/ending", each half with an optional key (`@V`, `@vi`…, relative to the tonic); the ending
 * takes the opening's key unless it gives its own. An ending in a new key makes the phrase modulate: the chord
 * where the keys meet belongs to both (a pivot). The material is in C major; in a minor key its 3rd and 6th are
 * lowered, and its 7th unless it sounds over V, and the chords are the minor key's (I → i, IV → iv, ii → ii°).
 */
import type { WorkSection } from '../content/forms';
import { PHRASE_ENDINGS, PHRASE_OPENINGS } from '../content/phrases';
import type { CpMark, CpStaffLine } from '../engine/counterpoint';
import {
  type FormPhraseInfo,
  type FormSectionInfo,
  KEY_DEGREES,
  type KeyDegree,
  type LargeSectionInfo,
} from '../engine/form';
import { intervalBetween, ordinal } from '../engine/interval';
import {
  C_MAJOR,
  degreeNote,
  degreeOfLetter,
  formatKey,
  key,
  type KeyContext,
} from '../engine/key';
import {
  type MelodyNote,
  melodyClef,
  melodySound,
  melodyStaffLine,
  melodyTicks,
  moveToKey,
  parseMelody,
} from '../engine/melody';
import {
  harmonyBass,
  harmonySound,
  type HarmonySpan,
  onsets,
  outerVoiceFaults,
  parseHarmony,
  prettyNumeral,
} from '../engine/nct';
import { CADENCE_ABBR, CADENCE_NAMES, cadenceAt, phraseLetters } from '../engine/phrase';
import { formatPitch, pitchToMidi } from '../engine/pitch';
import { WHOLE } from '../engine/rhythm';
import type { TimedNote } from '../engine/rhythmPlayback';
import type { Timeline, TimelineRow, TimelineSpan } from '../engine/timeline';

const QUARTER = WHOLE / 4;
/** Seconds a quarter note lasts: a little quicker than the phrase drill, since these pieces are longer. */
export const FORM_QUARTER_SECONDS = 0.42;
/** A large form goes a little quicker: it's long. */
export const LARGE_QUARTER_SECONDS = 0.36;

/** The key a degree names, in a major home key: I, IV, V major; ii, iii, vi minor. */
export function keyAt(home: KeyContext, degree: KeyDegree): KeyContext {
  const n = KEY_DEGREES.indexOf(degree);
  const tonic = degreeNote(home, [1, 2, 3, 4, 5, 6][n] ?? 1);
  return key(tonic, degree === degree.toUpperCase() ? 'major' : 'minor');
}

export interface FormPhraseSpec {
  opening: string;
  ending: string;
  /** The opening's key. */
  from: KeyDegree;
  /** The ending's key: where it cadences. */
  to: KeyDegree;
}

export interface FormSectionSpec {
  /** A, B, C, Dev, or T / K / R (transition, closing, retransition). */
  theme: string;
  /** Its name in the timeline: "Refrain", "Exposition: primary theme"…; by default the theme. */
  name: string;
  repeated: boolean;
  phrases: FormPhraseSpec[];
}

const isDegree = (s: string): s is KeyDegree => (KEY_DEGREES as readonly string[]).includes(s);

function half(text: string, fallback: KeyDegree): [string, KeyDegree] {
  const [id = '', k] = text.split('@');
  if (k !== undefined && !isDegree(k)) throw new Error(`Not a key degree: "${k}"`);
  return [id, k ?? fallback];
}

/** The piece's text (see the module comment) as sections. */
export function parseForm(text: string): FormSectionSpec[] {
  return text
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((section) => {
      const m = /^([A-Za-z]+)(?:=([^:]+))?(::?)\s*(.*)$/.exec(section);
      if (!m) throw new Error(`Not a section: "${section}"`);
      const [, theme = '', name, colons = ':', body = ''] = m;
      return {
        theme,
        name: name?.trim() ?? theme,
        repeated: colons === '::',
        phrases: body
          .split(/\s+/)
          .filter(Boolean)
          .map((p) => {
            const [o = '', e = ''] = p.split('/');
            const [opening, from] = half(o, 'I');
            const [ending, to] = half(e, from);
            return { opening, ending, from, to };
          }),
      };
    });
}

// ── Building ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Major numerals in a minor key: I → i, ii → ii°, iii → III, IV → iv, vi → VI; V stays (raised 7th). */
const IN_MINOR: Record<string, string> = { I: 'i', ii: 'ii°', iii: 'III', IV: 'iv', vi: 'VI' };
const minorNumeral = (label: string) =>
  label.replace(/^(I|ii|iii|IV|vi)(?![IiVv])/, (root) => IN_MINOR[root] ?? root);

/** Chords as text in a key: in a minor key, the minor key's chords. */
function harmonyIn(text: string, k: KeyContext): HarmonySpan[] {
  if (k.mode === 'major') return parseHarmony(text, k);
  return parseHarmony(
    text
      .split(/\s+/)
      .map((t) => {
        const [label = '', value = ''] = t.split('/').length > 2 ? splitLast(t) : t.split('/');
        return `${minorNumeral(label)}/${value}`;
      })
      .join(' '),
    k,
  );
}

/** "I6/4/h" → ["I6/4", "h"]. */
function splitLast(t: string): [string, string] {
  const i = t.lastIndexOf('/');
  return [t.slice(0, i), t.slice(i + 1)];
}

/**
 * C-major material in `k`, its tonic nearest C4. In a minor key 3̂ is lowered, 7̂ too unless it sounds over V
 * (harmonic minor), and 6̂ unless it steps to a raised 7̂ (melodic minor: no augmented 2nd).
 */
function melodyIn(text: string, k: KeyContext, spans: readonly HarmonySpan[]): MelodyNote[] {
  const moved = moveToKey(parseMelody(text), C_MAJOR, key(k.tonic, 'major'));
  if (k.mode === 'major') return moved;
  const at = onsets(moved);
  const degrees = moved.map((n) => (n.pitch ? degreeOfLetter(k, n.pitch.letter) : 0));
  const raised7 = moved.map((_, i) => {
    const t = at[i] ?? 0;
    return (
      degrees[i] === 7 &&
      (spans.find((s) => t >= s.start && t < s.end)?.label.startsWith('V') ?? false)
    );
  });
  const nextPitched = (i: number) => moved.findIndex((n, j) => j > i && n.pitch);
  return moved.map((n, i) => {
    if (!n.pitch) return n;
    const d = degrees[i];
    const next = nextPitched(i);
    const lower =
      d === 3 || (d === 7 && !raised7[i]) || (d === 6 && !(next >= 0 && raised7[next] === true));
    return lower ? { ...n, pitch: { ...n.pitch, accidental: n.pitch.accidental - 1 } } : n;
  });
}

export interface BuiltFormPhrase {
  spec: FormPhraseSpec;
  info: FormPhraseInfo;
  melody: MelodyNote[];
  /** Its chords from 0, the opening's in its key, the ending's in its own. */
  spans: HarmonySpan[];
  /** How many of `spans` belong to the opening. */
  openingChords: number;
  start: number;
  beats: number;
}

export interface BuiltSection {
  spec: FormSectionSpec;
  phrases: BuiltFormPhrase[];
  start: number;
  beats: number;
}

export interface FormPieceBuilt {
  key: KeyContext;
  sections: BuiltSection[];
  /** All phrases in order, as written (repeats once). */
  phrases: BuiltFormPhrase[];
  melody: MelodyNote[];
  spans: HarmonySpan[];
  bass: MelodyNote[];
}

const ending = (id: string) => {
  const e = PHRASE_ENDINGS.find((x) => x.id === id);
  if (!e) throw new Error(`Unknown phrase ending "${id}"`);
  return e;
};
const opening = (id: string) => {
  const o = PHRASE_OPENINGS.find((x) => x.id === id);
  if (!o) throw new Error(`Unknown phrase opening "${id}"`);
  return o;
};

function buildPhrase(
  spec: FormPhraseSpec,
  home: KeyContext,
): BuiltFormPhrase & { halves: MelodyNote[][] } {
  const o = opening(spec.opening);
  const e = ending(spec.ending);
  const k1 = keyAt(home, spec.from);
  const k2 = keyAt(home, spec.to);
  const first = harmonyIn(o.harmony, k1);
  const firstTicks = first.at(-1)?.end ?? 0;
  const second = harmonyIn(e.harmony, k2).map((s) => ({
    ...s,
    start: s.start + firstTicks,
    end: s.end + firstTicks,
  }));
  const spans = [...first, ...second];
  const head = melodyIn(o.melody, k1, first);
  const tail = melodyIn(e.melody, k2, harmonyIn(e.harmony, k2));
  const melody = [...head, ...tail];
  return {
    spec,
    info: { opening: spec.opening, ending: spec.ending, cadence: e.cadence, key: spec.to },
    melody,
    spans,
    openingChords: first.length,
    start: 0,
    beats: melodyTicks(melody) / QUARTER,
    halves: [head, tail],
  };
}

const MELODY_LOW = 57;
const MELODY_HIGH = 84;
const midis = (line: readonly MelodyNote[]) =>
  line.flatMap((n) => (n.pitch ? [pitchToMidi(n.pitch)] : []));

/**
 * How many octaves to move each half phrase, so the melody never leaps more than an octave where halves meet (a
 * key change puts each half in its own key's register, from `moveToKey`) and stays in range: the shifts with the
 * fewest such leaps, then the fewest halves moved, then the smallest leaps (a shortest path through the halves).
 */
function halfShifts(halves: readonly MelodyNote[][]): number[] {
  const SHIFTS = [0, -1, 1];
  const lines = halves.map(midis);
  const fits = (ms: readonly number[], d: number) =>
    d === 0 || ms.every((m) => m + 12 * d >= MELODY_LOW && m + 12 * d <= MELODY_HIGH);
  // best[i][s]: [cost, the shift before]
  const best: [number, number][][] = [];
  lines.forEach((ms, i) => {
    best.push(
      SHIFTS.map((d) => {
        if (!fits(ms, d)) return [Infinity, 0];
        const own = d === 0 ? 0 : 50;
        if (i === 0) return [own, 0];
        const last = lines[i - 1]?.at(-1);
        const first = ms[0];
        return SHIFTS.reduce<[number, number]>(
          (b, e, k) => {
            const before = best[i - 1]?.[k]?.[0] ?? Infinity;
            const leap =
              last === undefined || first === undefined
                ? 0
                : Math.abs(first + 12 * d - (last + 12 * e));
            const cost = before + own + leap + (leap > 12 ? 1000 : 0);
            return cost < b[0] ? [cost, k] : b;
          },
          [Infinity, 0],
        );
      }),
    );
  });
  const shifts: number[] = [];
  const lastRow = best.at(-1) ?? [];
  let k = lastRow.reduce((b, c, i) => (c[0] < (lastRow[b]?.[0] ?? Infinity) ? i : b), 0);
  for (let i = best.length - 1; i >= 0; i--) {
    shifts.unshift(SHIFTS[k] ?? 0);
    k = best[i]?.[k]?.[1] ?? 0;
  }
  return shifts;
}

const octaves = (line: readonly MelodyNote[], d: number): MelodyNote[] =>
  d === 0
    ? [...line]
    : line.map((n) => (n.pitch ? { ...n, pitch: { ...n.pitch, octave: n.pitch.octave + d } } : n));

/** Chords moved by `ticks`. */
function shift(spans: readonly HarmonySpan[], ticks: number): HarmonySpan[] {
  return spans.map((s) => ({ ...s, start: s.start + ticks, end: s.end + ticks }));
}

/** The piece in `home` (a major key), as written: each section once. */
export function buildForm(text: string, home: KeyContext): FormPieceBuilt {
  let beat = 0;
  const specs = parseForm(text);
  const raw = specs.map((spec) => spec.phrases.map((p) => buildPhrase(p, home)));
  const shifts = halfShifts(raw.flat().flatMap((p) => p.halves));
  let h = 0;
  const sections = specs.map((spec, si): BuiltSection => {
    const start = beat;
    const phrases = (raw[si] ?? []).map(({ halves, ...p }) => {
      const melody = halves.flatMap((half) => octaves(half, shifts[h++] ?? 0));
      const built = { ...p, melody, start: beat };
      beat += built.beats;
      return built;
    });
    return { spec, phrases, start, beats: beat - start };
  });
  const phrases = sections.flatMap((s) => s.phrases);
  const melody = phrases.flatMap((p) => p.melody);
  const spans = phrases.flatMap((p) => shift(p.spans, p.start * QUARTER));
  return { key: home, sections, phrases, melody, spans, bass: harmonyBass(spans, { melody }) };
}

/** The sections and phrases as the form engine sees them. */
export const formSections = (piece: FormPieceBuilt): FormSectionInfo[] =>
  piece.sections.map((s) => ({ phrases: s.phrases.map((p) => p.info), repeated: s.spec.repeated }));

const LARGE_THEMES = ['A', 'B', 'C', 'Dev'];

/** A large section: a theme or development, with the transition, closing or retransition after it. */
export interface LargeGroup {
  theme: string;
  key: KeyDegree;
  /** Indices into `piece.sections`. */
  sections: number[];
}

/** The large sections in order, each transition, closing or retransition joined to the section before it. */
export function largeGroups(piece: FormPieceBuilt): LargeGroup[] {
  const groups: LargeGroup[] = [];
  piece.sections.forEach((s, i) => {
    const last = groups.at(-1);
    if (LARGE_THEMES.includes(s.spec.theme) || !last)
      groups.push({ theme: s.spec.theme, key: s.phrases[0]?.spec.from ?? 'I', sections: [i] });
    else last.sections.push(i);
  });
  return groups;
}

/** The large sections as the form engine sees them. */
export const largeSections = (piece: FormPieceBuilt): LargeSectionInfo[] =>
  largeGroups(piece).map(({ theme, key }) => ({ theme, key }));

/** A piece made of some of another's sections, in order (the large-form key question plays A, then one). */
export function sectionsText(text: string, sections: readonly number[]): string {
  const parts = text.split('|');
  return sections.map((i) => parts[i]?.trim() ?? '').join(' | ');
}

/**
 * What's wrong with the piece, if anything: part-writing faults within a phrase (each half in its own key), a
 * phrase whose cadence doesn't read as its ending's in its key, a melody out of range or leaping more than an
 * octave or by an augmented interval, a bass below C2, leaping over an octave or by an augmented interval.
 */
export function formProblems(piece: FormPieceBuilt): string[] {
  const problems: string[] = [];
  let at = 0;
  for (const [i, p] of piece.phrases.entries()) {
    const bass = piece.bass.slice(at, at + p.spans.length);
    at += p.spans.length;
    const k1 = keyAt(piece.key, p.spec.from);
    const k2 = keyAt(piece.key, p.spec.to);
    // Each half's leading tone in its own key; parallels and 7ths across the whole phrase.
    const n = p.openingChords;
    const cut = p.spans[n]?.start ?? Infinity;
    const starts = onsets(p.melody);
    const head = p.melody.filter((_, j) => (starts[j] ?? 0) < cut);
    const tail = p.melody.filter((_, j) => (starts[j] ?? 0) >= cut);
    const tailSpans = shift(p.spans.slice(n), -cut);
    const found = [
      ...outerVoiceFaults(head, bass.slice(0, n), p.spans.slice(0, n), k1),
      ...outerVoiceFaults(tail, bass.slice(n), tailSpans, k2),
      ...outerVoiceFaults(p.melody, bass, p.spans, k2).filter((f) => f.startsWith('Parallel')),
    ];
    problems.push(...new Set(found));
    const read = cadenceAt(p.spans, p.melody, k2);
    if (read !== p.info.cadence)
      problems.push(
        `Phrase ${String(i + 1)} should end with a ${CADENCE_ABBR[p.info.cadence]} in ${formatKey(k2)} but reads as ${read ? CADENCE_ABBR[read] : 'no cadence'}.`,
      );
  }
  const check = (line: readonly MelodyNote[], name: string, low: number, high: number) => {
    const ps = line.flatMap((n) => (n.pitch ? [n.pitch] : []));
    if (ps.some((p) => pitchToMidi(p) < low || pitchToMidi(p) > high))
      problems.push(`The ${name} goes out of range.`);
    ps.slice(1).forEach((b, i) => {
      const a = ps[i];
      if (!a) return;
      if (Math.abs(pitchToMidi(b) - pitchToMidi(a)) > 12)
        problems.push(`The ${name} leaps more than an octave.`);
      const { number, quality } = intervalBetween(a, b);
      if (quality === 'A' || quality === 'AA')
        problems.push(
          `The ${name} leaps by an augmented ${ordinal(number)}, ${formatPitch(a)}–${formatPitch(b)}.`,
        );
    });
  };
  // As played: a repeat goes back to its section's start, and mustn't leap there either.
  const played = playedPiece(piece);
  check(played.melody, 'melody', MELODY_LOW, MELODY_HIGH);
  check(played.bass, 'bass', 36, 64);
  return problems;
}

// ── Playing ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The sections in the order they're played: a repeated section twice. */
export function playOrder(piece: FormPieceBuilt): { section: number; repeat: boolean }[] {
  return piece.sections.flatMap((s, i) =>
    s.spec.repeated
      ? [
          { section: i, repeat: false },
          { section: i, repeat: true },
        ]
      : [{ section: i, repeat: false }],
  );
}

/**
 * The piece as it's played, repeats written out: each section in `playOrder`, none repeated, its phrases (octaves
 * and bass as built) in a row. A quiz writes a piece this way, so repeat signs and sections don't give its form
 * away; `formProblems` checks its leaps, where a repeat goes back to the start.
 */
export function playedPiece(piece: FormPieceBuilt): FormPieceBuilt {
  // Each phrase's bass notes, one per chord.
  const bassOf = new Map<BuiltFormPhrase, MelodyNote[]>();
  let at = 0;
  for (const p of piece.phrases) {
    bassOf.set(p, piece.bass.slice(at, at + p.spans.length));
    at += p.spans.length;
  }
  let beat = 0;
  const sections = playOrder(piece).map(({ section }): BuiltSection => {
    const s = piece.sections[section] as BuiltSection;
    const start = beat;
    const phrases = s.phrases.map((p) => {
      const copy = { ...p, start: beat };
      beat += p.beats;
      return copy;
    });
    return { spec: { ...s.spec, repeated: false }, phrases, start, beats: beat - start };
  });
  const order = playOrder(piece).flatMap(({ section }) => piece.sections[section]?.phrases ?? []);
  const phrases = sections.flatMap((s) => s.phrases);
  return {
    key: piece.key,
    sections,
    phrases,
    melody: phrases.flatMap((p) => p.melody),
    spans: phrases.flatMap((p) => shift(p.spans, p.start * QUARTER)),
    bass: order.flatMap((p) => bassOf.get(p) ?? []),
  };
}

/** The piece as played, repeats included: chords, bass and melody. */
export function formSound(
  piece: FormPieceBuilt,
  quarterSeconds = FORM_QUARTER_SECONDS,
): TimedNote[] {
  let at = 0;
  const out: TimedNote[] = [];
  for (const { section } of playOrder(piece)) {
    const s = piece.sections[section];
    if (!s) continue;
    const from = s.start * QUARTER;
    const to = (s.start + s.beats) * QUARTER;
    const inside = (start: number) => start >= from && start < to;
    const startsOf = (line: readonly MelodyNote[]) => onsets(line);
    const slice = (line: readonly MelodyNote[]) => {
      const st = startsOf(line);
      return line.filter((_, i) => inside(st[i] ?? 0));
    };
    const spans = shift(
      piece.spans.filter((x) => inside(x.start)),
      -from,
    );
    const melody = slice(piece.melody);
    const bass = slice(piece.bass);
    const offset = at * quarterSeconds;
    const notes = [
      ...harmonySound(spans, quarterSeconds, { bass, melody }),
      ...melodySound(bass, quarterSeconds),
      ...melodySound(melody, quarterSeconds),
    ];
    out.push(...notes.map((n) => ({ ...n, start: n.start + offset })));
    at += s.beats;
  }
  return out;
}

// ── Showing ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Phrase letters across the piece: a, a′, b… (by opening and cadence, as in ch. 13). */
export const formLetters = (piece: FormPieceBuilt) =>
  phraseLetters(piece.phrases.map((p) => ({ opening: p.info.opening, cadence: p.info.cadence })));

const keyName = (piece: FormPieceBuilt, d: KeyDegree) => formatKey(keyAt(piece.key, d));

export interface FormLineOptions {
  /** Over each phrase's first note: its letter, its number, or nothing. */
  phraseLabels?: 'letters' | 'numbers' | 'none';
  /** The cadence over each phrase's last note, with its key when it isn't the tonic. */
  cadences?: boolean;
  /** Numerals under the bass, each new key named where it starts ("G: IV"). */
  numerals?: boolean;
  /** The section's letter (or number) and repeat signs over its first and last notes. */
  sections?: 'letters' | 'numbers';
  /** Phrases to highlight. */
  marked?: readonly number[];
}

/** The melody over the bass, as written: a phrase a system (four bars). */
export function formLines(piece: FormPieceBuilt, opts: FormLineOptions = {}): CpStaffLine[] {
  const letters = formLetters(piece);
  const above: (string | undefined)[] = [];
  const marks: (CpMark | undefined)[] = [];
  const add = (at: number, text: string) => {
    above[at] = above[at] ? `${above[at] ?? ''} · ${text}` : text;
  };
  let index = 0;
  let phraseIndex = 0;
  piece.sections.forEach((s, si) => {
    const sectionFirst = index;
    s.phrases.forEach((p) => {
      const first = index;
      const last = index + p.melody.length - 1;
      if (first === sectionFirst && opts.sections) {
        const name = opts.sections === 'letters' ? s.spec.name : `Section ${String(si + 1)}`;
        add(first, `${s.spec.repeated ? '‖: ' : ''}${name}`);
      }
      const label =
        opts.phraseLabels === 'letters'
          ? letters[phraseIndex]
          : opts.phraseLabels === 'numbers'
            ? String(phraseIndex + 1)
            : undefined;
      if (label) add(first, label);
      if (opts.cadences)
        add(
          last,
          `${CADENCE_ABBR[p.info.cadence]}${p.info.key === 'I' ? '' : ` in ${p.info.key}`}`,
        );
      if (opts.marked?.includes(phraseIndex))
        for (let j = first; j <= last; j++) marks[j] = 'selected';
      index += p.melody.length;
      phraseIndex++;
    });
    if (s.spec.repeated && opts.sections) add(index - 1, ':‖');
  });
  // Numerals: each phrase's chords in their own key, a new key named where it starts.
  const below: (string | undefined)[] = [];
  if (opts.numerals) {
    const starts = onsets(piece.bass);
    let current: KeyDegree | null = null;
    let spanIndex = 0;
    for (const p of piece.phrases)
      p.spans.forEach((s, j) => {
        const k = j < p.openingChords ? p.spec.from : p.spec.to;
        const prefix =
          k !== current
            ? `${formatKey(keyAt(piece.key, k)).replace(/ (major|minor)$/, (m) => (m === ' major' ? '' : 'm'))}: `
            : '';
        current = k;
        const t = piece.spans[spanIndex]?.start;
        const note = starts.indexOf(t ?? -1);
        if (note >= 0) below[note] = `${prefix}${prettyNumeral(s.label)}`;
        spanIndex++;
      });
  }
  return [
    melodyStaffLine('Melody', melodyClef(piece.melody), piece.melody, marks, { above }),
    melodyStaffLine('Bass', 'bass', piece.bass, [], { below }),
  ];
}

/** Where each played section starts, in beats, repeats included. */
export function playedSections(piece: FormPieceBuilt) {
  let at = 0;
  return playOrder(piece).map((o) => {
    const s = piece.sections[o.section] as BuiltSection;
    const out = { ...o, s, start: at };
    at += s.beats;
    return out;
  });
}

/**
 * A key in a timeline's narrow boxes, the book's way: a major key's tonic in capitals ("E♭"), a minor key's in
 * lower case ("f♯").
 */
export function shortKey(k: KeyContext): string {
  const name = formatKey(k).replace(/ (major|minor)$/, '');
  return k.mode === 'minor' ? name.toLowerCase() : name;
}

/** The keys the played phrases are in, a span for each key (a modulating phrase has two). */
function keySpans(
  piece: FormPieceBuilt,
  played: ReturnType<typeof playedSections>,
): TimelineSpan[] {
  const spans: TimelineSpan[] = [];
  for (const o of played)
    for (const p of o.s.phrases) {
      const start = o.start + (p.start - o.s.start);
      const mid = start + (p.spans[p.openingChords]?.start ?? 0) / QUARTER;
      const keys: [number, number, KeyDegree][] =
        p.spec.from === p.spec.to
          ? [[start, start + p.beats, p.spec.from]]
          : [
              [start, mid, p.spec.from],
              [mid, start + p.beats, p.spec.to],
            ];
      for (const [a, b, k] of keys) {
        const prev = spans.at(-1);
        const label = shortKey(keyAt(piece.key, k));
        if (prev && prev.label === label && prev.end === a) prev.end = b;
        else spans.push({ start: a, end: b, label, detail: `${keyName(piece, k)} (${k})` });
      }
    }
  return spans;
}

/** What a section is called in a plan: its theme letter, or what it does. */
export const THEME_WORDS: Record<string, string> = {
  Dev: 'Development',
  T: 'Transition',
  K: 'Closing',
  R: 'Retransition',
};

export interface FormTimelineOptions {
  /** Name the sections (and show phrases, keys and cadences), or just number them. */
  reveal: boolean;
  /**
   * Unrevealed, a small form's numbers: its phrases in the order they're played (the default: every piece looks
   * alike, so the number of sections and repeats don't give its form away), or its sections ("1", "1 again").
   */
  numbered?: 'phrases' | 'sections';
  /**
   * A large form: numbered by its large sections (a transition, closing or retransition counted with the section
   * before it); revealed, its sections, letter scheme and keys.
   */
  large?: boolean;
  quarterSeconds?: number;
}

/**
 * The piece as played, as a timeline. A small form: its sections (numbered, or named when revealed); when revealed,
 * phrases with their letters, keys, and cadences. A large form: see `large`.
 */
export function formTimeline(piece: FormPieceBuilt, opts: FormTimelineOptions): Timeline {
  const {
    reveal,
    large = false,
    numbered = 'phrases',
    quarterSeconds = FORM_QUARTER_SECONDS,
  } = opts;
  const played = playedSections(piece);
  const length = played.reduce((a, o) => a + o.s.beats, 0);
  const timeline = (rows: TimelineRow[]): Timeline => ({
    rows,
    length,
    beatsPerBar: 4,
    secondsPerBeat: quarterSeconds,
  });
  if (large) {
    const groups = largeGroups(piece);
    const startOf = (i: number) => played.find((o) => o.section === i)?.start ?? 0;
    const groupSpans = groups.map((g, n): TimelineSpan => {
      const first = g.sections[0] ?? 0;
      const last = g.sections.at(-1) ?? first;
      const end = startOf(last) + (piece.sections[last]?.beats ?? 0);
      const names = g.sections.map((i) => piece.sections[i]?.spec.name ?? '').join(', then ');
      return reveal
        ? {
            start: startOf(first),
            end,
            label: g.theme,
            detail: `${g.theme}: ${names}, ${keyName(piece, g.key)}`,
          }
        : { start: startOf(first), end, label: String(n + 1), detail: `Section ${String(n + 1)}` };
    });
    if (!reveal) return timeline([{ name: 'Sections', spans: groupSpans }]);
    return timeline([
      {
        name: 'Sections',
        spans: groupSpans.map((sp, n) => {
          const i = groups[n]?.sections[0] ?? 0;
          return { ...sp, label: piece.sections[i]?.spec.name ?? '' };
        }),
      },
      { name: 'Form', spans: groupSpans },
      { name: 'Keys', spans: keySpans(piece, played) },
    ]);
  }
  const letters = formLetters(piece);
  const indexOf = new Map(piece.phrases.map((p, i) => [p, i]));
  const sectionSpans: TimelineSpan[] = played.map((o) => {
    const name = reveal ? o.s.spec.name : `Section ${String(o.section + 1)}`;
    const label = o.repeat ? `${name} (repeat)` : name;
    const k = o.s.phrases[0]?.spec.from ?? 'I';
    return {
      start: o.start,
      end: o.start + o.s.beats,
      // Revealed, the box shows the name alone (the repeat's in the detail): a minuet and trio has twelve boxes.
      label: reveal ? name : o.repeat ? `${String(o.section + 1)} again` : String(o.section + 1),
      detail: reveal ? `${label}, ${keyName(piece, k)}` : label,
    };
  });
  if (!reveal && numbered === 'phrases') {
    let n = 0;
    return timeline([
      {
        name: 'Phrases',
        spans: played.flatMap((o) =>
          o.s.phrases.map((p) => {
            n++;
            const start = o.start + (p.start - o.s.start);
            return { start, end: start + p.beats, label: String(n), detail: `Phrase ${String(n)}` };
          }),
        ),
      },
    ]);
  }
  if (!reveal) return timeline([{ name: 'Sections', spans: sectionSpans }]);
  const phraseSpans: TimelineSpan[] = [];
  for (const o of played)
    for (const p of o.s.phrases) {
      const start = o.start + (p.start - o.s.start);
      const i = indexOf.get(p) ?? 0;
      phraseSpans.push({
        start,
        end: start + p.beats,
        label: `${letters[i] ?? ''} ${CADENCE_ABBR[p.info.cadence]}`,
        detail: `Phrase ${letters[i] ?? ''}, ending with a ${CADENCE_NAMES[p.info.cadence]} in ${keyName(piece, p.info.key)}`,
      });
    }
  // A row of more than 16 spans is drawn as a bar chart (`FormTimeline`): a long piece leaves its phrases out.
  const phrases = phraseSpans.length <= 16;
  return timeline([
    { name: 'Sections', spans: sectionSpans },
    ...(phrases ? [{ name: 'Phrases', spans: phraseSpans }] : []),
    { name: 'Keys', spans: keySpans(piece, played) },
  ]);
}

/**
 * A large form's plan, read without hearing it: its large sections by theme letter ("Dev" a development; a
 * transition, closing or retransition counted with the section before it) over the keys.
 */
export function formPlan(piece: FormPieceBuilt, quarterSeconds = FORM_QUARTER_SECONDS): Timeline {
  const played = playedSections(piece);
  const startOf = (i: number) => played.find((o) => o.section === i)?.start ?? 0;
  return {
    rows: [
      {
        name: 'Sections',
        spans: largeGroups(piece).map((g) => {
          const first = g.sections[0] ?? 0;
          const last = g.sections.at(-1) ?? first;
          return {
            start: startOf(first),
            end: startOf(last) + (piece.sections[last]?.beats ?? 0),
            label: g.theme,
            detail: THEME_WORDS[g.theme] ?? g.theme,
          };
        }),
      },
      { name: 'Keys', spans: keySpans(piece, played) },
    ],
    length: played.reduce((a, o) => a + o.s.beats, 0),
    beatsPerBar: 4,
    secondsPerBeat: quarterSeconds,
  };
}

// ── Named works ──────────────────────────────────────────────────────────────────────────────────────────────

/** "bar 5" or "bars 1–8". */
export const workBars = (s: Pick<WorkSection, 'from' | 'to'>) =>
  s.from === s.to ? `bar ${String(s.from)}` : `bars ${String(s.from)}–${String(s.to)}`;

/** A named work's key in a narrow box, the book's way: "C major (III)" → "C (III)", "A minor" → "a". */
export const shortWorkKey = (key: string) =>
  key.replace(/^([A-G][♭♯]?) (major|minor)/, (_, tonic: string, mode: string) =>
    mode === 'minor' ? tonic.toLowerCase() : tonic,
  );

const workSpan = (s: WorkSection): TimelineSpan => ({
  start: s.from - 1,
  end: s.to,
  label: s.short ?? s.label,
  detail: [s.label, workBars(s), s.key, s.detail].filter(Boolean).join(', '),
});

/**
 * A named work (`content/forms.ts`) as a timeline for `WorkTimeline`, a beat a bar: its sections, the themes inside
 * them, and its keys (a span for each stretch in one key).
 */
export function workTimeline(sections: readonly WorkSection[]): Timeline {
  const rows = (['sections', 'themes'] as const)
    .map((row) => ({
      name: row === 'sections' ? 'Sections' : 'Themes',
      spans: sections.filter((s) => s.row === row).map(workSpan),
    }))
    .filter((r) => r.spans.length > 0);
  const keyed = sections
    .filter((s): s is WorkSection & { key: string } => !!s.key)
    .sort((a, b) => a.from - b.from);
  const keys: TimelineSpan[] = [];
  for (const s of keyed) {
    const prev = keys.at(-1);
    if (prev && prev.end > s.from - 1) continue; // the same stretch, on the other row
    const label = shortWorkKey(s.key);
    if (prev && prev.label === label && prev.end === s.from - 1) {
      prev.end = s.to;
      prev.detail = `${s.key}, bars ${String(prev.start + 1)}–${String(s.to)}`;
      continue;
    }
    keys.push({ start: s.from - 1, end: s.to, label, detail: `${s.key}, ${workBars(s)}` });
  }
  if (keys.length > 0) rows.push({ name: 'Keys', spans: keys });
  const length = Math.max(...sections.map((s) => s.to));
  return { rows, length, beatsPerBar: 1, secondsPerBeat: 1 };
}
