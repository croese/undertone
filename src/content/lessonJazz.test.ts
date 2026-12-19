/// <reference types="node" />
/**
 * The chords in the ch. 31 lessons (M9a): every `JazzChords` symbol and `JazzChordExplorer` start reads, in the
 * course's own style, and the worked examples' notes are the chords their text arrives at.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { identifyJazz, JAZZ_FAMILIES, parseJazzSymbol } from '../engine/jazz';
import { parsePitch, pitchToMidi } from '../engine/pitch';

const dir = join(process.cwd(), 'src/content/lessons/ch31');
const text = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8'));
const attrs = (tag: string, name: string) =>
  text.flatMap((t) =>
    [...t.matchAll(new RegExp(`<${tag}\\b[^>]*?\\b${name}="([^"]*)"`, 'g'))].map((m) => m[1] ?? ''),
  );

describe('jazz lessons', () => {
  it('write symbols the way the course does', () => {
    const symbols = [
      ...attrs('JazzChords', 'symbols').flatMap((s) => s.split('|')),
      ...attrs('JazzChordExplorer', 'start'),
    ];
    expect(symbols.length).toBeGreaterThan(40);
    for (const s of symbols) expect(parseJazzSymbol(s).symbol).toBe(s);
    const families = JAZZ_FAMILIES.map((f) => f.id as string);
    for (const f of attrs('JazzChordExplorer', 'families').flatMap((x) => x.split('|')))
      expect(families).toContain(f);
  });

  it('analyze the worked examples correctly', () => {
    const notes = attrs('Example', 'notes').map((n) => n.split('+').map(parsePitch));
    const names = notes.map((n) => identifyJazz(n.map(pitchToMidi))[0]?.chord.symbol);
    expect(names).toEqual(['E♭7(♯11,♯9)', 'F13sus(♭9)']);
  });
});
