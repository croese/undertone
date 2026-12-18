import { describe, expect, it } from 'vitest';
import { keyFromSignature } from '../../engine/key';
import { cadenceAt, classifyPhrases, PHRASE_FORMS } from '../../engine/phrase';
import { createRng } from '../framework/rng';
import {
  buildPiece,
  ENDING_IDS,
  OPENING_IDS,
  parseSpecs,
  pieceProblems,
  pieceTimeline,
} from '../phrases';
import { nowPlaying } from '../../engine/timeline';
import { phraseGenerator, weakFirstPair } from './phrase';

const all = phraseGenerator.parse({ kinds: ['form', 'cadence'], maxKeyAccidentals: 3 });

describe('phrases in combination: the drill', () => {
  it('rejects a one-form tier', () => {
    expect(() => phraseGenerator.parse({ forms: ['parallelPeriod'] })).toThrow();
  });

  it.each(PHRASE_FORMS.map((f) => [f]))(
    'form: %s tiers ask only for their forms, with no faults',
    (form) => {
      const p = phraseGenerator.parse({
        forms: [form, form === 'phraseChain' ? 'phraseGroup' : 'phraseChain'],
      });
      for (let seed = 1; seed <= 40; seed++) {
        const q = phraseGenerator.generate(createRng(seed), p, 'read');
        const piece = buildPiece(
          parseSpecs(q.data.phrases),
          keyFromSignature(q.data.signature, 'major'),
        );
        expect(pieceProblems(piece)).toEqual([]);
        expect(p.forms).toContain(classifyPhrases(piece.phrases.map((x) => x.info)));
        expect(phraseGenerator.check(q, phraseGenerator.solve(q)).correct).toBe(true);
      }
    },
  );

  it('never asks for a double period whose first pair is already a period (PR 21)', () => {
    const p = phraseGenerator.parse({ forms: ['doublePeriod', 'repeatedPeriod'] });
    let doubles = 0;
    // 60 seeds, with an explicit timeout: each builds and part-writes a piece (PR 23 review).
    for (let seed = 1; seed <= 60; seed++) {
      const q = phraseGenerator.generate(createRng(seed), p, seed % 2 ? 'read' : 'hear');
      const piece = buildPiece(
        parseSpecs(q.data.phrases),
        keyFromSignature(q.data.signature, 'major'),
      );
      const infos = piece.phrases.map((x) => x.info);
      if (classifyPhrases(infos) !== 'doublePeriod') continue;
      doubles++;
      expect(weakFirstPair(infos)).toBe(true);
    }
    expect(doubles).toBeGreaterThan(10);
  }, 30_000);

  it('names both phrases while elided ones overlap, with the right article (PR 21)', () => {
    const k = keyFromSignature(0, 'major');
    const piece = buildPiece(parseSpecs('step-down/iac-third rising-arpeggio/pac-passing'), k, {
      elide: true,
    });
    const timeline = pieceTimeline(piece, true);
    const second = piece.phrases[1];
    if (!second) throw new Error('no second phrase');
    const now = nowPlaying(timeline, second.start + 1);
    expect(now).toHaveLength(2);
    expect(now[0]).toMatch(/Phrase 1.*an imperfect authentic cadence/);
    expect(now[1]).toMatch(/Phrase 2/);
  });

  it('every opening and ending makes a phrase with no fault, in every key it may use (PR 21)', () => {
    for (let sig = -3; sig <= 3; sig++) {
      const k = keyFromSignature(sig, 'major');
      for (const opening of OPENING_IDS)
        for (const ending of ENDING_IDS)
          expect(
            pieceProblems(buildPiece([{ opening, ending }], k)),
            `${opening}/${ending}, ${String(sig)}`,
          ).toEqual([]);
    }
  });

  it('finds an augmented leap in the bass', () => {
    const piece = buildPiece(parseSpecs('step-down/hc-plain'), keyFromSignature(0, 'major'));
    const bass = piece.bass.map((n, i) =>
      i === 0
        ? { ...n, pitch: { letter: 'F' as const, accidental: 0, octave: 2 } }
        : i === 1
          ? { ...n, pitch: { letter: 'B' as const, accidental: 0, octave: 2 } }
          : n,
    );
    expect(pieceProblems({ ...piece, bass })).toContain(
      'The bass leaps by an augmented 4th, F2–B2.',
    );
  });

  it('asks for every form it may, across seeds and keys', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const q = phraseGenerator.generate(createRng(seed), all, seed % 2 ? 'read' : 'hear');
      const piece = buildPiece(
        parseSpecs(q.data.phrases),
        keyFromSignature(q.data.signature, 'major'),
      );
      expect(pieceProblems(piece)).toEqual([]);
      const a = phraseGenerator.solve(q);
      if (a.kind !== 'choice') throw new Error('not a choice');
      seen.add(a.id);
      if (q.data.kind === 'cadence') {
        const [ph] = piece.phrases;
        if (!ph) throw new Error('no phrase');
        expect(cadenceAt(ph.spans, ph.melody, piece.key)).toBe(a.id);
      }
    }
    for (const f of PHRASE_FORMS) expect(seen).toContain(f);
    for (const c of ['pac', 'iac', 'hc', 'pc', 'dc']) expect(seen).toContain(c);
  });

  it('read: a phrase a row, numbered, numerals under the bass; hear: a timeline, no staff', () => {
    const p = phraseGenerator.parse({ forms: ['parallelPeriod', 'contrastingPeriod'] });
    const read = phraseGenerator.generate(createRng(5), p, 'read');
    expect(read.prompt.staff?.barsPerSystem).toBe(4);
    const [melody, bass] = read.prompt.staff?.lines ?? [];
    expect(melody?.notes[0]?.above).toBe('1');
    expect(bass?.notes[0]?.below).toBeTruthy();
    expect(read.prompt.timeline?.rows[0]?.spans.map((s) => s.label)).toEqual([
      'Phrase 1',
      'Phrase 2',
    ]);
    const hear = phraseGenerator.generate(createRng(5), p, 'hear');
    expect(hear.prompt.staff).toBeUndefined();
    expect(hear.prompt.timed?.notes.length).toBeGreaterThan(0);
  });

  it('cadence questions show no numerals', () => {
    const p = phraseGenerator.parse({ kinds: ['cadence'], cadences: ['pac', 'iac'] });
    const q = phraseGenerator.generate(createRng(2), p, 'read');
    expect(q.prompt.staff?.lines?.[1]?.notes.every((n) => !n.below)).toBe(true);
    expect(q.input.kind === 'choice' && q.input.options.map((o) => o.id)).toEqual(['pac', 'iac']);
  });

  it('explains a wrong answer and logs the confusion; the feedback shows letters and cadences', () => {
    const p = phraseGenerator.parse({ forms: ['parallelPeriod', 'contrastingPeriod'] });
    const q = phraseGenerator.generate(createRng(7), p, 'read');
    const right = phraseGenerator.solve(q);
    if (right.kind !== 'choice') throw new Error('not a choice');
    const wrong = right.id === 'parallelPeriod' ? 'contrastingPeriod' : 'parallelPeriod';
    const r = phraseGenerator.check(q, { kind: 'choice', id: wrong });
    expect(r.correct).toBe(false);
    expect(r.feedback.message).toMatch(/begin (alike|differently)/);
    expect(r.confusion?.topic).toBe('phraseForm');
    expect(r.feedback.timeline?.rows.map((row) => row.name)).toContain('Cadences');
    expect(r.feedback.answer.lines?.[0]?.notes[0]?.above).toBe('a');
    if (!r.confusion) throw new Error('no confusion');
    const focused = phraseGenerator.focus?.(p, r.confusion);
    expect(focused?.forms.sort()).toEqual(['contrastingPeriod', 'parallelPeriod']);
  });
});
