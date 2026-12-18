/**
 * Progressions for the accompaniment patterns (book ch. 14, M8c): four bars, a chord a bar (Roman numerals), in
 * any major key. Common progressions, not anyone's song: a progression isn't a melody.
 */
export interface TextureProgression {
  id: string;
  name: string;
  /** A chord a bar; "ii-V" splits a bar. */
  bars: string;
  /**
   * The chorale texture's harmony: each bar's chord, then another, so the harmony changes every half bar (and
   * from the last half bar back to the first). No iii or vii°: the bass is the root.
   */
  chorale: string;
}

export const TEXTURE_PROGRESSIONS: readonly TextureProgression[] = [
  { id: 'axis', name: 'I–V–vi–IV', bars: 'I V vi IV', chorale: 'I-vi V-I vi-ii IV-V' },
  {
    id: 'fifties',
    name: 'I–vi–IV–V (the 50s progression)',
    bars: 'I vi IV V',
    chorale: 'I-V vi-ii IV-I V-vi',
  },
  { id: 'plain', name: 'I–IV–V–I', bars: 'I IV V I', chorale: 'I-vi IV-ii V-vi I-V' },
  { id: 'turn', name: 'vi–IV–I–V', bars: 'vi IV I V', chorale: 'vi-ii IV-V I-IV V-I' },
  { id: 'climb', name: 'I–ii–IV–V', bars: 'I ii IV V', chorale: 'I-vi ii-vi IV-I V-vi' },
];

export function textureProgression(id: string): TextureProgression {
  const p = TEXTURE_PROGRESSIONS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown progression "${id}"`);
  return p;
}
