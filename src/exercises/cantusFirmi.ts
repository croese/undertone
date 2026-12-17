/** The cantus firmi (`content/cantusFirmi.ts`) read into pitches and modes, for the generator and the UI (M7c). */
import { CANTUS_FIRMUS_DATA } from '../content/cantusFirmi';
import type { CpMode } from '../engine/counterpoint';
import { parsePitch, parsePitchName, type Pitch } from '../engine/pitch';

export interface CantusFirmus {
  id: string;
  /** "Fux: D dorian", "Original: E minor". */
  label: string;
  source: 'fux' | 'original';
  mode: CpMode;
  notes: Pitch[];
}

export const CANTUS_FIRMI: readonly CantusFirmus[] = CANTUS_FIRMUS_DATA.map((d) => ({
  id: d.id,
  label: `${d.source === 'fux' ? 'Fux' : 'Original'}: ${d.final} ${d.mode}`,
  source: d.source,
  mode: { final: parsePitchName(d.final), mode: d.mode },
  notes: d.notes.split(' ').map(parsePitch),
}));

export const FUX_IDS = CANTUS_FIRMI.filter((c) => c.source === 'fux').map((c) => c.id);

export function cantusFirmus(id: string): CantusFirmus | undefined {
  return CANTUS_FIRMI.find((c) => c.id === id);
}
