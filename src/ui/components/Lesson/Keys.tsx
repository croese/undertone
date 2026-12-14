/**
 * A small piano in a lesson: some keys highlighted and named, e.g. <Keys highlight="C4 E4 G4" />. Click a
 * key to hear it. The range covers the highlighted notes (whole octaves, C to B), or `from`–`to`.
 */
import { useServices } from '../../../app/useServices';
import { formatPitch, parsePitch, pitchToMidi } from '../../../engine/pitch';
import { PianoKeyboard } from '../PianoKeyboard/PianoKeyboard';
import { parseColumns } from './notesText';
import styles from './Lesson.module.css';

export interface KeysProps {
  highlight?: string;
  from?: string;
  to?: string;
  caption?: string;
}

export function Keys({ highlight = '', from, to, caption }: KeysProps) {
  const { audio } = useServices();
  const pitches = highlight ? parseColumns(highlight).flat() : [];
  const midis = pitches.map(pitchToMidi);
  const names = new Map(pitches.map((p) => [pitchToMidi(p), formatPitch(p)]));
  const lowest = midis.length ? Math.min(...midis) : 60;
  const highest = midis.length ? Math.max(...midis) : 71;
  const low = from ? pitchToMidi(parsePitch(from)) : lowest - (lowest % 12);
  const high = to ? pitchToMidi(parsePitch(to)) : highest - (highest % 12) + 11;
  const label =
    caption ?? (pitches.length ? `Keys: ${pitches.map(formatPitch).join(', ')}` : 'Piano keys');

  return (
    <figure className={styles.keys} aria-label={label}>
      <PianoKeyboard
        low={low}
        high={high}
        held={midis}
        keyLabel={(m) => names.get(m) ?? null}
        onPress={(m) => {
          audio.playChord([m], 0.8);
        }}
      />
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
