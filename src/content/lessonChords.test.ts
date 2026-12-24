// Every chord symbol in the chapter 6 lessons names the notes drawn with it.
import { readdirSync, readFileSync } from 'node:fs';
import { chordTones, parseChordSymbol } from '../engine/chord';
import { formatPitchName, parsePitchName, pitchToMidi } from '../engine/pitch';
import { parseRhythm } from '../engine/rhythm';
import { parseColumns } from '../ui/components/Lesson/notesText';

const DIR = 'src/content/lessons/ch06';
const files = readdirSync(DIR).map((file) => ({
  file,
  text: readFileSync(`${DIR}/${file}`, 'utf8'),
}));
const tags = (name: string) =>
  files.flatMap(({ file, text }) =>
    [...text.matchAll(new RegExp(`<${name}\\s([^]*?)/>`, 'g'))].map((m) => {
      const prop = (p: string) => new RegExp(`\\b${p}="([^"]*)"`).exec(m[1] ?? '')?.[1] ?? '';
      return { file, notes: prop('notes'), labels: prop('labels'), chords: prop('chords'), prop };
    }),
  );

const SYMBOL = /^[A-G][♯♭]?(m|°|\+|sus[24]|add[49])?(\/[A-G][♯♭]?)?$/;
/** A symbol's notes and bass; the engine doesn't read "add" chords. */
function read(symbol: string): { tones: string[]; bass: string } {
  const add = /^(.+)add([49])$/.exec(symbol);
  if (add) {
    const root = parsePitchName(add[1] ?? '');
    const extra = chordTones(root, add[2] === '4' ? 'sus4' : 'sus2')[1];
    const tones = [...chordTones(root, 'maj'), ...(extra ? [extra] : [])];
    return { tones: tones.map(formatPitchName), bass: formatPitchName(root) };
  }
  const chord = parseChordSymbol(symbol);
  return { tones: chord.tones.map(formatPitchName), bass: formatPitchName(chord.bass) };
}

describe('chords in chapter 6 lessons', () => {
  const examples = tags('Example');

  it('finds them', () => {
    expect(examples.length).toBeGreaterThan(20);
    expect(tags('RhythmExample').filter((e) => e.chords)).toHaveLength(2);
  });

  it.each(examples.map((e) => [`${e.file}: ${e.notes}`, e] as const))('%s', (_, e) => {
    const columns = parseColumns(e.notes);
    const labels = e.labels ? e.labels.split('|') : [];
    if (labels.length > 0) expect(labels).toHaveLength(columns.length);
    labels.forEach((label, i) => {
      if (!SYMBOL.test(label)) return;
      const notes = [...(columns[i] ?? [])].sort((a, b) => pitchToMidi(a) - pitchToMidi(b));
      const { tones, bass } = read(label);
      expect([...new Set(notes.map(formatPitchName))].sort(), label).toEqual([...tones].sort());
      expect(notes.map(formatPitchName)[0], label).toBe(bass);
    });
  });

  it('names the examples to try as their answers do', () => {
    const answers: Record<string, string[]> = {
      'inverted-triads.mdx': ['Em/B', 'A/C♯', 'B°/D'],
      'analyzing-chords.mdx': ['G/B', 'Am/C', 'F♯°/A'],
    };
    for (const [file, symbols] of Object.entries(answers)) {
      const quiz = examples.find((e) => e.file === file && e.labels === '1|2|3');
      const columns = parseColumns(quiz?.notes ?? '');
      const text = files.find((f) => f.file === file)?.text ?? '';
      symbols.forEach((symbol, i) => {
        expect(text).toContain(`**${symbol}**`);
        const { tones, bass } = read(symbol);
        const names = (columns[i] ?? []).map(formatPitchName);
        expect([...new Set(names)].sort()).toEqual([...tones].sort());
        expect(names[0]).toBe(bass);
      });
    }
  });

  it('puts a chord tone under every symbol of a lead sheet', () => {
    for (const e of tags('RhythmExample').filter((x) => x.chords)) {
      const notes = parseColumns(e.notes).map((c) => c.map(formatPitchName)[0] ?? '');
      const symbols = e.chords.split('|');
      expect(symbols).toHaveLength(notes.length);
      expect(parseRhythm(e.prop('rhythm'))).toHaveLength(notes.length);
      symbols.forEach((s, i) => {
        if (s) expect(read(s).tones, s).toContain(notes[i]);
      });
    }
  });
});
