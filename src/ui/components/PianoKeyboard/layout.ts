/**
 * Geometry for the on-screen piano: which keys are white/black and where black keys sit.
 * Positions are in "white-key units" so CSS can scale them with one custom property.
 */
import { isBlackKey } from '../../../engine/midi';

export interface WhiteKey {
  midi: number;
  /** 0-based position among the white keys. */
  index: number;
}

export interface BlackKey {
  midi: number;
  /** Centre of the black key, in white-key widths from the left edge. */
  center: number;
}

export interface PianoLayout {
  whites: WhiteKey[];
  blacks: BlackKey[];
}

/** Layout for the inclusive range [low, high]. The range should start and end on white keys. */
export function pianoLayout(low: number, high: number): PianoLayout {
  const whites: WhiteKey[] = [];
  const blacks: BlackKey[] = [];
  for (let midi = low; midi <= high; midi++) {
    if (isBlackKey(midi)) {
      // A black key sits on the boundary after the white keys laid out so far.
      blacks.push({ midi, center: whites.length });
    } else {
      whites.push({ midi, index: whites.length });
    }
  }
  return { whites, blacks };
}
