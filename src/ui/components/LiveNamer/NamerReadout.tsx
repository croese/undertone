/**
 * The text half of the Live Namer: what the held notes are called. Pure display of `nameNotes`'s result.
 */
import { formatPitch, formatPitchName } from '../../../engine/pitch';
import type { ChordReading, NamerResult } from '../../../engine/namer';
import { RomanNumeral } from '../RomanNumeral/RomanNumeral';
import styles from './LiveNamer.module.css';

/** ", 5th omitted" when a reading needs a member that wasn't played. */
function omitted(reading: ChordReading): string {
  return reading.chord.missing.length > 0 ? `, ${reading.chord.missing.join(' and ')} omitted` : '';
}

function Reading({ reading, keyName }: { reading: ChordReading; keyName: string }) {
  return (
    <>
      <span className={styles.symbol} data-testid="chord-symbol">
        {reading.chord.symbol}
      </span>
      {reading.roman ? (
        <span className={styles.roman} data-testid="roman">
          <RomanNumeral analysis={reading.roman} />
        </span>
      ) : (
        <span className={styles.noRoman}>not diatonic in {keyName}</span>
      )}
    </>
  );
}

export function NamerReadout({ result, keyName }: { result: NamerResult; keyName: string }) {
  switch (result.kind) {
    case 'empty':
      return <p className={styles.placeholder}>Hold some notes: one, two, or a chord.</p>;
    case 'note': {
      const [p] = result.pitches;
      return (
        <div className={styles.readout}>
          <p className={styles.headline}>
            <span className={styles.symbol}>{p ? formatPitch(p) : ''}</span>
          </p>
          <p className={styles.detail}>
            {result.degree ? `The ${result.degree} in ${keyName}.` : `Not in ${keyName}'s scale.`}
          </p>
        </div>
      );
    }
    case 'interval':
      return (
        <div className={styles.readout}>
          <p className={styles.headline}>
            <span className={styles.symbol} data-testid="interval">
              {result.name}
            </span>
          </p>
          <p className={styles.detail}>
            {result.longName}
            {result.simple ? ` (a compound ${result.simple})` : ''}:{' '}
            {result.pitches.map(formatPitch).join('–')}
          </p>
        </div>
      );
    case 'notes':
      return (
        <div className={styles.readout}>
          <p className={styles.detail}>
            {result.pitches.map(formatPitch).join(' ')}: not a triad or seventh chord the namer
            knows.
          </p>
        </div>
      );
    case 'chord': {
      const { best, alternatives } = result;
      return (
        <div className={styles.readout}>
          <p className={styles.headline}>
            <Reading reading={best} keyName={keyName} />
          </p>
          <p className={styles.detail}>
            {formatPitchName(best.chord.root)} {best.qualityName}, {best.inversionName}
            {omitted(best)}.
          </p>
          {alternatives.length > 0 ? (
            <div className={styles.alternatives}>
              <h3>Could also be read as</h3>
              <ul>
                {alternatives.map((a) => (
                  <li key={a.chord.symbol}>
                    <Reading reading={a} keyName={keyName} />
                    <span className={styles.altDetail}>
                      {a.qualityName}, {a.inversionName}
                      {omitted(a)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      );
    }
  }
}
