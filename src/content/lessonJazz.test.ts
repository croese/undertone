/// <reference types="node" />
/**
 * The chords in the ch. 31 and 32 lessons (M9a–b): every `JazzChords` symbol and `JazzChordExplorer` start reads, in the
 * course's own style, and the worked examples' notes are the chords their text arrives at.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { identifyJazz, JAZZ_FAMILIES, parseJazzSymbol } from '../engine/jazz';
import { identifyChord } from '../engine/chord';
import { SCALE_INFO, usualScales } from '../engine/chordScale';
import { key } from '../engine/key';
import { parsePitch, pitchToMidi } from '../engine/pitch';
import { SCALE_TYPES } from '../engine/scale';
import { isPandiatonic, readPlaning, readStack } from '../engine/sonority';
import { parallels } from '../test/parallels';
import { PROGRESSION_IDS } from '../exercises/jazzProgressions';

const read = (chapter: string) => {
  const dir = join(process.cwd(), 'src/content/lessons', chapter);
  return readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8'));
};
const ch31 = read('ch31');
const ch32 = read('ch32');
const text = [...ch31, ...ch32];
const attrs = (tag: string, name: string, from = text) =>
  from.flatMap((t) =>
    [...t.matchAll(new RegExp(`<${tag}\\b[^>]*?\\b${name}="([^"]*)"`, 'g'))].map((m) => m[1] ?? ''),
  );

describe('jazz lessons', () => {
  it('write symbols the way the course does', () => {
    const symbols = [
      ...attrs('JazzChords', 'symbols').flatMap((s) => s.split('|')),
      ...attrs('JazzChordExplorer', 'start'),
      ...attrs('ChordScaleExplorer', 'start'),
    ];
    expect(symbols.length).toBeGreaterThan(40);
    for (const s of symbols) expect(parseJazzSymbol(s).symbol).toBe(s);
    const families = JAZZ_FAMILIES.map((f) => f.id as string);
    for (const f of attrs('JazzChordExplorer', 'families').flatMap((x) => x.split('|')))
      expect(families).toContain(f);
  });

  it('analyze the worked examples correctly', () => {
    const notes = attrs('Example', 'notes', ch31).map((n) => n.split('+').map(parsePitch));
    const names = notes.map((n) => identifyJazz(n.map(pitchToMidi))[0]?.chord.symbol);
    expect(names).toEqual(['E♭7(♯11,♯9)', 'F13sus(♭9)']);
  });

  it('name scales and progressions the app has', () => {
    for (const t of attrs('JazzScales', 'types').flatMap((x) => x.split('|')))
      expect(SCALE_TYPES as string[]).toContain(t);
    for (const p of attrs('JazzVoicings', 'progression'))
      expect(PROGRESSION_IDS as string[]).toContain(p);
  });

  it('list the same scales for each chord as the engine finds', () => {
    const table = ch31.find((t) => t.includes('## The usual answers'));
    const rows = [...(table ?? '').matchAll(/^\| (\S.*?) \| (.*?) \|$/gm)].slice(2, 15);
    expect(rows).toHaveLength(13);
    for (const [, chords = '', scales = ''] of rows)
      for (const suffix of chords.split(', ')) {
        const found = usualScales(parseJazzSymbol(`C${suffix}`)).map((s) => SCALE_INFO[s].name);
        const listed = scales
          .replace(', whole step first', ' (whole–half)')
          .replace(', half step first', ' (half–whole)')
          .split(' or ');
        expect(listed, suffix).toEqual(found);
      }
  });
});

describe('chapter 32 lessons', () => {
  const columns = attrs('Example', 'notes', ch32).map((n) =>
    n.split(' ').map((c) => c.split('+').map(parsePitch)),
  );
  it('have examples that are what they say', () => {
    const [pandiatonic, functional, polychord, stacks] = [...columns].sort(
      (a, b) => (a[0]?.length ?? 0) - (b[0]?.length ?? 0) || b.length - a.length,
    );
    const C = key('C', 'major');
    expect(isPandiatonic(pandiatonic ?? [], C)).toBe(true);
    expect(isPandiatonic(functional ?? [], C)).toBe(false);
    expect(functional?.map((c) => identifyChord(c)[0]?.symbol)).toEqual(['C', 'F', 'G', 'C']);
    expect(parallels(functional ?? [])).toEqual([]);
    expect(readPlaning(functional ?? [])).toBeNull();
    const all = [polychord ?? [], stacks ?? []];
    const restacked = all.find((c) => c.length === 4) ?? [];
    expect(restacked.map((c) => readStack(c)?.kind)).toEqual([
      'tertian',
      'quartal',
      'quintal',
      'secundal',
    ]);
    const sets = restacked.map((c) => [...new Set(c.map((p) => p.letter))].sort().join(''));
    expect(new Set(sets)).toEqual(new Set(['ACDEFG']));
    const poly = all.find((c) => c.length === 1)?.[0] ?? [];
    expect(identifyChord(poly.slice(0, 3))[0]?.symbol).toBe('C');
    expect(identifyChord(poly.slice(3))[0]?.symbol).toBe('D/F♯');
  });
});
