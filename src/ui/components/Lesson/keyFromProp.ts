import { type KeyContext, parseKeyId } from '../../../engine/key';

/** "C-major", "A-minor" (or "A♭-major") → a key, falling back to C major. */
export function keyFromProp(id: string | undefined): KeyContext {
  try {
    return parseKeyId(id ?? 'C-major');
  } catch {
    return parseKeyId('C-major');
  }
}
