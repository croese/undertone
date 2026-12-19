/**
 * Jazz chords in a lesson (ch. 31, M9a): each symbol's notes stacked on a staff, worked out by the engine, with
 * the symbols underneath and a play button.
 *
 * <JazzChords symbols="C7|C9|C9(13)" caption="…" />
 */
import { useServices } from '../../../app/useServices';
import { parseJazzSymbol, stackJazzChord } from '../../../engine/jazz';
import { formatPitch, pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

export function JazzChords({ symbols, caption }: { symbols: string; caption: string }) {
  const { audio } = useServices();
  const chords = symbols.split('|').map((s) => parseJazzSymbol(s.trim()));
  const columns = chords.map((c) =>
    stackJazzChord(c, 4).sort((a, b) => pitchToMidi(a) - pitchToMidi(b)),
  );
  const spoken = chords
    .map((c, i) => `${c.symbol}: ${(columns[i] ?? []).map(formatPitch).join(' ')}`)
    .join('; ');
  return (
    <figure className={styles.example}>
      <LabelledStaff
        clef="treble"
        columns={columns}
        under={chords.map((c) => c.symbol)}
        width={70 + chords.length * 92}
        label={spoken}
      />
      <figcaption className={styles.caption}>
        <Button
          aria-label={`Play: ${caption}`}
          onClick={() => {
            audio.playSteps(
              columns.map((c) => c.map(pitchToMidi)),
              1.3,
            );
          }}
        >
          ▶ Play
        </Button>{' '}
        {caption}
      </figcaption>
    </figure>
  );
}
