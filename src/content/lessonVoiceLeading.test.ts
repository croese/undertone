/// <reference types="node" />
/**
 * The four-part examples in the harmony lessons (ch. 9 and 16–23) follow the part-writing rules they
 * teach (book ch. 26–27): no parallel 5ths or octaves, no augmented 2nd in a voice, and no error from the
 * voice-leading checker (M7). Pop examples that plane on purpose (§9.6) are allowed.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseColumns, parseNcts, parseWrong } from '../ui/components/Lesson/notesText';
import { type Pitch, pitchToMidi } from '../engine/pitch';
import { augmentedSeconds, parallelPerfects } from '../engine/voicing';
import { key, type KeyContext, parseKeyId } from '../engine/key';
import { displayedAccidentals } from '../engine/notation';
import { parseProgression, type ProgressionChord } from '../engine/progression';
import {
  checkVoiceLeading,
  type FourVoices,
  type VoicedChord,
  VOICE_NAMES,
  voiceLeadingErrors,
} from '../engine/voiceLeading';
import { pitchClass } from '../engine/pitch';

const lessonDir = join(process.cwd(), 'src/content/lessons');
const lessons: Record<string, string> = Object.fromEntries(
  [
    'ch09',
    'ch16',
    'ch17',
    'ch18',
    'ch19',
    'ch20',
    'ch21',
    'ch22',
    'ch23',
    'ch26',
    'ch27',
    'ch28',
    'ch29',
  ].flatMap((chapter) =>
    readdirSync(join(lessonDir, chapter))
      .filter((f) => f.endsWith('.mdx'))
      .map((f) => [`${chapter}/${f}`, readFileSync(join(lessonDir, chapter, f), 'utf8')]),
  ),
);

/** Lessons whose examples move in parallel on purpose: chords planing in popular music. */
const PLANING = new Set(['subtonic-in-pop', 'i-vii-vi-vii']);

interface Found {
  lesson: string;
  /** The chapter folder: "ch22". */
  chapter: string;
  example: string;
  notes: string;
  labels?: string;
  keySig?: string;
  /** Four-part examples (ch. 26–27): `satb`, and the notes marked as mistakes. */
  satb: boolean;
  wrong?: string;
}

const examples: Found[] = Object.entries(lessons).flatMap(([path, text]) => {
  const lesson = /([^/]+)\.mdx$/.exec(path)?.[1] ?? path;
  const chapter = path.split('/')[0] ?? '';
  return [...text.matchAll(/<Example\b[^>]*?\bnotes="([^"]+)"[^>]*?\/>/g)].map((m) => {
    const labels = /\blabels="([^"]*)"/.exec(m[0])?.[1];
    const keySig = /\bkeySig="([^"]*)"/.exec(m[0])?.[1];
    const wrong = /\bwrong="([^"]*)"/.exec(m[0])?.[1];
    return {
      satb: /\bsatb\b/.test(m[0]) || wrong !== undefined,
      ...(wrong === undefined ? {} : { wrong }),
      lesson,
      chapter,
      example: /caption="([^"]*)"/.exec(m[0])?.[1] ?? m[0].slice(0, 60),
      notes: m[1] ?? '',
      ...(labels === undefined ? {} : { labels }),
      ...(keySig === undefined ? {} : { keySig }),
    };
  });
});

describe('harmony lesson examples', () => {
  it('finds the examples', () => {
    expect(Object.keys(lessons).length).toBeGreaterThanOrEqual(34);
    expect(examples.length).toBeGreaterThan(20);
  });

  it('have no parallel 5ths or octaves and no augmented 2nds', () => {
    const problems: string[] = [];
    for (const { lesson, example, notes, wrong } of examples) {
      // Planing on purpose, and the mistakes ch. 26–27 show (checked below).
      if (PLANING.has(lesson) || wrong !== undefined) continue;
      const columns = parseColumns(notes);
      for (let i = 1; i < columns.length; i++) {
        const [a = [], b = []] = [columns[i - 1], columns[i]];
        // Part writing needs the same voices in both chords; melodies and changing textures are skipped.
        if (a.length < 2 || a.length !== b.length) continue;
        const parallels = parallelPerfects(a.map(pitchToMidi), b.map(pitchToMidi));
        const aug = augmentedSeconds(a, b);
        if (parallels + aug > 0) {
          problems.push(
            `${lesson} "${example}", chords ${String(i)}→${String(i + 1)}: ${String(parallels)} parallel(s), ${String(aug)} augmented 2nd(s)`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

/** The examples found by part of their caption. */
function exampleWith(caption: string): Pitch[][] {
  const found = examples.find((e) => e.example.includes(caption));
  if (!found) throw new Error(`No example captioned "${caption}"`);
  return parseColumns(found.notes);
}

/** How each voice moves from chord `i` to the next, in semitones, from the bass up. */
function moves(columns: Pitch[][], i: number): number[] {
  const [a = [], b = []] = [columns[i], columns[i + 1]];
  return a.map((p, v) => pitchToMidi(b[v] as Pitch) - pitchToMidi(p));
}

describe('tendency tones in the chromatic lesson examples (review of M6b)', () => {
  it('V–vi and V–♭VI: the bass rises by step, the leading tone rises to 1̂, the others fall', () => {
    for (const caption of ['V to vi.', 'V to ♭VI, A♭ major.']) {
      const cols = exampleWith(caption);
      const at = cols.length - 2;
      const [bass, ...upper] = moves(cols, at);
      expect(bass === 1 || bass === 2).toBe(true);
      const v = cols[at] as Pitch[];
      upper.forEach((m, i) => {
        if (v[i + 1]?.letter === 'B') expect(m).toBe(1);
        else expect(m).toBeLessThanOrEqual(0);
      });
    }
  });

  it('ii°⁶–V⁷ in E♭ major: C♭ falls to B♭ in the same voice', () => {
    const cols = exampleWith('C♭ (♭6̂) in ii°⁶');
    const from = cols[1] as Pitch[];
    const v = from.findIndex((p) => p.letter === 'C' && p.accidental === -1);
    expect(v).toBeGreaterThan(0);
    expect(moves(cols, 1)[v]).toBe(-1);
  });

  it('the lament bass in 21.7 shows ♮ where G and F come back after G♯ and F♯ (M6c)', () => {
    const cols = exampleWith('falls by half steps');
    const signs = cols.map((col, i) => {
      const bass = col[0] as Pitch;
      return displayedAccidentals([bass], key('A', 'minor'), cols[i - 1] ?? [])[0];
    });
    // A2 G♯2 G2 F♯2 F2 E2 E2 A2
    expect(signs.slice(0, 6)).toEqual([null, '♯', '♮', '♯', '♮', null]);
  });

  it('the lament bass in 21.7 falls by half steps from 1̂ to 5̂', () => {
    const bass = exampleWith('falls by half steps').map((c) => pitchToMidi(c[0] as Pitch));
    expect(bass.slice(0, 6).map((m, i) => (i === 0 ? 0 : m - (bass[i - 1] as number)))).toEqual([
      0, -1, -1, -1, -1, -1,
    ]);
  });
});

/** Superscript figures in a lesson label, as the progression parser writes them. */
const FIGURES: [string, string][] = [
  ['⁶₄', '6/4'],
  ['⁶₅', '6/5'],
  ['⁴₃', '4/3'],
  ['⁴₂', '4/2'],
  ['⁺⁶', '+6'],
  ['⁷', '7'],
  ['⁶', '6'],
  ['⁺', '+'],
];

/**
 * A lesson's Roman-numeral labels as a progression: "C: I|vi⁶=G: ii⁶|V⁷|I" reads as
 * "C: I G: vi6=ii6 V7 I", in the key of the example's signature.
 */
function labelledProgression(found: Found): { start: KeyContext; text: string } | null {
  if (!found.labels || !found.keySig) return null;
  const [tonic = 'C', mode = 'major'] = found.keySig.split('-');
  const start = parseKeyId(`${tonic}-${mode}`);
  const text = found.labels
    .split('|')
    .map((label) => {
      let t = label.trim();
      for (const [sup, plain] of FIGURES) t = t.replaceAll(sup, plain);
      const pivot = /^(.+)=([A-Ga-g][♯♭]?): (.+)$/.exec(t);
      return pivot ? `${pivot[2] ?? ''}: ${pivot[1] ?? ''}=${pivot[3] ?? ''}` : t;
    })
    .join(' ');
  return { start, text };
}

const pcSet = (pcs: number[]) => [...new Set(pcs)].sort((a, b) => a - b);

/** The modulation chapters, whose labels name every chord (review of M6c). */
const labelled = examples.filter((e) => ['ch22', 'ch23'].includes(e.chapter) && e.labels);

function parsedLabels(found: Found): { columns: Pitch[][]; chords: ProgressionChord[] } {
  const p = labelledProgression(found);
  if (!p) throw new Error(`no labels: ${found.example}`);
  const parsed = parseProgression(p.text, p.start);
  if (!parsed.ok) throw new Error(`${found.lesson} "${found.example}": ${p.text}: ${parsed.error}`);
  return { columns: parseColumns(found.notes), chords: parsed.chords };
}

describe('the labels of the modulation lessons (review of M6c)', () => {
  it('finds labelled examples in ch. 22–23', () => {
    expect(labelled.length).toBeGreaterThan(15);
  });

  it('name the chords their notes spell, with the bass the notes have, in both keys of a pivot', () => {
    const problems: string[] = [];
    for (const found of labelled) {
      const { columns, chords } = parsedLabels(found);
      expect(chords.length, found.example).toBe(columns.length);
      chords.forEach((c, i) => {
        const col = columns[i] ?? [];
        const notes = pcSet(col.map(pitchClass));
        const where = `${found.lesson} "${found.example}", chord ${String(i + 1)}`;
        for (const [reading, chord] of [
          [c.analysis.text, c.chord],
          ...(c.pivot ? [[c.pivot.analysis.text, c.pivot.chord] as const] : []),
        ] as const) {
          const tones = pcSet(chord.tones.map(pitchClass));
          // Every note is a chord tone, and at most one chord tone (the 5th) is left out.
          const extra = notes.filter((n) => !tones.includes(n));
          if (extra.length > 0 || tones.length - notes.length > 1) {
            problems.push(`${where}: ${reading} is not the notes played`);
          }
          if (col[0] && pitchClass(col[0]) !== pitchClass(chord.bass)) {
            problems.push(`${where}: ${reading} has a different bass than the notes`);
          }
        }
      });
    }
    expect(problems).toEqual([]);
  });

  it("let the 7th of V⁷ fall by step into I (an augmented 6th's ♯4̂ rises instead)", () => {
    const problems: string[] = [];
    let checked = 0;
    for (const found of labelled) {
      const { columns, chords } = parsedLabels(found);
      chords.forEach((c, i) => {
        const next = chords[i + 1];
        const a = c.analysis;
        if (a.numeral !== 'V' || a.applied !== undefined || c.chord.quality !== 'dom7') return;
        if (c.pivot?.analysis.chromatic === 'augmentedSixth') return;
        if (!next || next.analysis.degree !== 1 || next.analysis.applied !== undefined) return;
        const seventh = c.chord.tones[3];
        const from = columns[i] ?? [];
        const to = columns[i + 1] ?? [];
        if (!seventh || from.length !== to.length) return;
        from.forEach((p, v) => {
          if (pitchClass(p) !== pitchClass(seventh)) return;
          checked++;
          const step = pitchToMidi(to[v] as Pitch) - pitchToMidi(p);
          if (step !== -1 && step !== -2) {
            problems.push(
              `${found.lesson} "${found.example}", chord ${String(i + 1)}: the 7th moves ${String(step)}`,
            );
          }
        });
      });
    }
    expect(checked).toBeGreaterThan(10);
    expect(problems).toEqual([]);
  });
});

describe('the voice-leading checker on the harmony lesson examples (M7)', () => {
  it('finds no errors in any four-part example (pop planing aside)', () => {
    const problems: string[] = [];
    for (const found of examples) {
      if (PLANING.has(found.lesson) || found.wrong !== undefined || found.satb) continue;
      const columns = parseColumns(found.notes);
      if (columns.length < 2 || !columns.every((c) => c.length === 4)) continue;
      const start = found.keySig ? parseKeyId(found.keySig) : key('C', 'major');
      // The modulation chapters name every chord, in its own key: use those readings (a German sixth
      // spelled as one, a pivot in its new key).
      const named = labelled.includes(found) ? parsedLabels(found).chords : null;
      const chords: VoicedChord[] = columns.map((c, i) => {
        const reading = named?.[i];
        return {
          voices: c as unknown as FourVoices,
          ...(reading ? { chord: reading.chord, analysis: reading.analysis } : {}),
        };
      });
      for (const v of voiceLeadingErrors(checkVoiceLeading(chords, start))) {
        problems.push(`${found.lesson} "${found.example}": ${v.message}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

/** The four-part examples of the voice-leading chapters (ch. 26–29), read by their labels. */
const fourPart = examples.filter((e) => e.satb);

function checkedExample(found: Found) {
  const { columns, chords } = parsedLabels(found);
  const start = parseKeyId(found.keySig ?? 'C-major');
  // Chapter 28's examples carry non-chord tones (M7b): checked with them.
  const ncts = parseNcts(found.notes);
  const voiced: VoicedChord[] = columns.map((c, i) => ({
    voices: c as unknown as FourVoices,
    chord: (chords[i] as ProgressionChord).chord,
    analysis: (chords[i] as ProgressionChord).analysis,
    ...(ncts?.[i] ? { ncts: ncts[i] } : {}),
  }));
  return { columns, chords, errors: voiceLeadingErrors(checkVoiceLeading(voiced, start)) };
}

describe('the four-part examples of the voice-leading lessons (M7)', () => {
  it('finds them, each with a key and a numeral per chord', () => {
    expect(fourPart.length).toBeGreaterThan(30);
    for (const found of fourPart) {
      expect(found.keySig, found.example).toBeDefined();
      const { columns, chords } = parsedLabels(found);
      expect(chords.length, found.example).toBe(columns.length);
      expect(
        columns.every((c) => c.length === 4),
        found.example,
      ).toBe(true);
    }
  });

  it('spell the chords their numerals name, over the right bass', () => {
    const problems: string[] = [];
    for (const found of fourPart) {
      const { columns, chords } = parsedLabels(found);
      chords.forEach((c, i) => {
        const col = columns[i] ?? [];
        const tones = pcSet(c.chord.tones.map(pitchClass));
        const notes = pcSet(col.map(pitchClass));
        const bass = col[0];
        if (
          notes.some((pc) => !tones.includes(pc)) ||
          !bass ||
          pitchClass(bass) !== pitchClass(c.chord.bass)
        )
          problems.push(`${found.lesson} "${found.example}", chord ${String(i + 1)} (${c.text})`);
      });
    }
    expect(problems).toEqual([]);
  });

  it('break no rule unless they show a mistake, and then break one where it is marked', () => {
    const problems: string[] = [];
    for (const found of fourPart) {
      const { errors } = checkedExample(found);
      if (found.wrong === undefined) {
        for (const v of errors) problems.push(`${found.lesson} "${found.example}": ${v.message}`);
        continue;
      }
      if (errors.length === 0) problems.push(`${found.lesson} "${found.example}": no error found`);
      for (const [at] of parseWrong(found.wrong)) {
        const [column, voice] = at.split(':').map(Number) as [number, number];
        const name = VOICE_NAMES[voice];
        const hit = errors.some(
          (e) =>
            (e.chord === column || e.from === column) &&
            name !== undefined &&
            e.voices.includes(name),
        );
        if (!hit) problems.push(`${found.lesson} "${found.example}": nothing wrong at ${at}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
