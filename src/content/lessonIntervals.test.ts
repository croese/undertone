// Every interval named under a chapter 5 example, or between two of its notes, is the one drawn.
import { readdirSync, readFileSync } from 'node:fs';
import {
  formatInterval,
  intervalBetween,
  ordinal,
  parseInterval,
  intervalSemitones,
  transpose,
} from '../engine/interval';
import { formatPitchName, parsePitch, type Pitch } from '../engine/pitch';
import { parseColumns } from '../ui/components/Lesson/notesText';

const DIR = 'src/content/lessons/ch05';
const text = (file: string) => readFileSync(`${DIR}/${file}`, 'utf8');
const examples = readdirSync(DIR).flatMap((file) =>
  [...text(file).matchAll(/<Example\s([^]*?)\/>/g)].map((m) => {
    const prop = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(m[1] ?? '')?.[1];
    return {
      file,
      notes: prop('notes') ?? '',
      labels: prop('labels')?.split('|') ?? [],
      steps: prop('steps')?.split('|') ?? [],
    };
  }),
);

/** Whether a label names an interval ("M3", "°5", "6th", "5"), rather than a note, a step or a number to answer. */
const names = (label: string) => /^([PMm+°]\d+|\d+(st|nd|rd|th)|octave|unison)$/.test(label);
const namesOf = (a: Pitch, b: Pitch) => {
  const i = intervalBetween(a, b);
  return [formatInterval(i), ordinal(i.number)];
};

describe('intervals in chapter 5 lessons', () => {
  it('finds them', () => {
    expect(examples.length).toBeGreaterThan(25);
  });

  it.each(examples.map((e) => [`${e.file}: ${e.notes}`, e] as const))('%s', (_, e) => {
    const columns = parseColumns(e.notes);
    if (e.labels.length > 0) expect(e.labels).toHaveLength(columns.length);
    if (e.steps.length > 0) expect(e.steps).toHaveLength(columns.length - 1);
    e.labels.forEach((label, i) => {
      const [low, high] = columns[i] ?? [];
      if (low && high && names(label)) expect(namesOf(low, high)).toContain(label);
    });
    e.steps.forEach((label, i) => {
      const [a, b] = [columns[i]?.[0], columns[i + 1]?.[0]];
      if (!a || !b) return;
      if (/^\d+$/.test(label)) expect(intervalBetween(a, b).number).toBe(Number(label));
      else if (names(label)) expect(namesOf(a, b)).toContain(label);
    });
  });

  it('pairs intervals that sound the same in the table in 5.5', () => {
    const rows = [
      ...text('augmented-and-diminished-intervals.mdx').matchAll(
        /^\| (\d+) \| (\S+)(?: or (\S+))? \| (\S*) ?\| (\S+), (\S+) \|$/gm,
      ),
    ];
    expect(rows).toHaveLength(13);
    for (const [, half, name = '', or = '', also = '', first, second] of rows) {
      const pair = [name, or || also].map(parseInterval);
      expect(pair.map(intervalSemitones)).toEqual([Number(half), Number(half)]);
      const above = pair.map((i) => formatPitchName(transpose(parsePitch('C4'), i)));
      expect(above).toEqual([first, second]);
    }
  });
});
