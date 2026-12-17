/** What renderStaff.ts and renderLines.ts share: VexFlow's names for keys, accidentals and signatures. */
import { signatureCount } from '../../../engine/key';
import type { Pitch } from '../../../engine/pitch';
import type { NoteMark, StaffModel } from './types';

export interface Colours {
  ink: string;
  marks: Record<NoteMark, string>;
}

export const ACCIDENTAL_CODES: Record<string, string> = {
  '♯': '#',
  '♭': 'b',
  '♮': 'n',
  '𝄪': '##',
  '𝄫': 'bb',
};

export function keySpec(model: Pick<StaffModel, 'keySignature'>): string | null {
  if (!model.keySignature) return null;
  const count = signatureCount(model.keySignature);
  if (count === 0) return null;
  return count > 0 ? `sharps_${String(count)}` : `flats_${String(-count)}`;
}

export function vexKey(p: Pitch): string {
  return `${p.letter.toLowerCase()}/${String(p.octave)}`;
}
