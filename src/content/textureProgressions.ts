/**
 * Progressions for the accompaniment patterns (book ch. 14, M8c): four bars, a chord a bar (Roman numerals), in
 * any major key. Common progressions, not anyone's song: a progression isn't a melody.
 */
export interface TextureProgression {
  id: string;
  name: string;
  /** A chord a bar; "ii-V" splits a bar. */
  bars: string;
}

export const TEXTURE_PROGRESSIONS: readonly TextureProgression[] = [
  { id: 'axis', name: 'I–V–vi–IV', bars: 'I V vi IV' },
  { id: 'fifties', name: 'I–vi–IV–V (the 50s progression)', bars: 'I vi IV V' },
  { id: 'plain', name: 'I–IV–V–I', bars: 'I IV V I' },
  { id: 'turn', name: 'vi–IV–I–V', bars: 'vi IV I V' },
  { id: 'climb', name: 'I–ii–IV–V', bars: 'I ii IV V' },
];

export function textureProgression(id: string): TextureProgression {
  const p = TEXTURE_PROGRESSIONS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown progression "${id}"`);
  return p;
}
