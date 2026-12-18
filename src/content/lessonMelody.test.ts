/// <reference types="node" />
/**
 * The melodies in the ch. 10–11 lessons (M8a) and the sentence in ch. 13 (M8b) parse, fill their chords exactly, and, where a `MelodyExample` is
 * marked `nct`, every note reads as a chord tone or a named non-chord tone: none is left unexplained. Melody and
 * bass keep the part-writing rules the drill keeps (`outerVoiceFaults`: no parallel 5ths or octaves at a chord
 * change, the leading tone rising to the tonic at V→I, no melodic 7th), and the accompaniment that plays with
 * them stays above the bass (and C3) and below the melody.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { melodyTicks, parseMelody } from '../engine/melody';
import {
  harmonyBass,
  harmonySound,
  onsets,
  outerVoiceFaults,
  parseHarmony,
  readMelody,
  soundingAt,
} from '../engine/nct';
import { pitchToMidi } from '../engine/pitch';
import { durationTicks } from '../engine/rhythm';
import { keyOf } from '../exercises/motives';

const lessonDir = join(process.cwd(), 'src/content/lessons');
const examples = ['ch10', 'ch11', 'ch13'].flatMap((chapter) =>
  readdirSync(join(lessonDir, chapter))
    .filter((f) => f.endsWith('.mdx'))
    .flatMap((f) =>
      [
        ...readFileSync(join(lessonDir, chapter, f), 'utf8').matchAll(/<MelodyExample\b[^>]*\/>/g),
      ].map((m) => ({ lesson: f, tag: m[0] })),
    ),
);

const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];

describe('lesson melodies', () => {
  it('finds the examples', () => {
    expect(examples.length).toBeGreaterThan(10);
  });

  it.each(examples.map((e) => [`${e.lesson}: ${attr(e.tag, 'caption') ?? ''}`, e.tag]))(
    '%s',
    (_name, tag) => {
      const key = keyOf(attr(tag, 'keyName') ?? '');
      const melody = parseMelody(attr(tag, 'melody') ?? '');
      const harmonyText = attr(tag, 'harmony');
      if (!harmonyText) return;
      const spans = parseHarmony(harmonyText, key);
      expect(spans.at(-1)?.end).toBe(melodyTicks(melody));
      const bassText = attr(tag, 'bass');
      const bass = bassText ? parseMelody(bassText) : harmonyBass(spans, { melody, key });
      expect(outerVoiceFaults(melody, bass, spans, key)).toEqual([]);
      const at = onsets(melody);
      harmonySound(spans, 1, { bass, melody, key }).forEach((chord, i) => {
        const span = spans[i];
        if (!span) return;
        const low = soundingAt(bass, span.start);
        const under = melody.flatMap((n, j) => {
          const from = at[j] ?? 0;
          const to = from + durationTicks(n.duration);
          return n.pitch && from < span.end && to > span.start ? [pitchToMidi(n.pitch)] : [];
        });
        for (const m of chord.midis) {
          expect(m).toBeGreaterThanOrEqual(48);
          if (low) expect(m).toBeGreaterThan(pitchToMidi(low));
          if (under.length > 0) expect(m).toBeLessThan(Math.min(...under));
        }
      });
      if (!/\bnct\b/.test(tag)) return;
      const unexplained = readMelody(melody, spans, key)
        .map((r, i) => (r.kind === 'unexplained' ? i : -1))
        .filter((i) => i >= 0);
      expect(unexplained).toEqual([]);
    },
  );
});
