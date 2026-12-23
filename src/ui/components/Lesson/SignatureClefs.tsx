/**
 * One key signature in all four clefs, side by side, e.g. <SignatureClefs keySig="C♯-major" />: every sharp in its place.
 */
import { formatKey, parseKeyId } from '../../../engine/key';
import { CLEFS } from '../../../engine/notation';
import { capitalise } from '../../../exercises/generators/shared';
import { LabelledStaff } from './LabelledStaff';
import styles from './Lesson.module.css';

export interface SignatureClefsProps {
  /** A key id, e.g. "C♯-major". */
  keySig: string;
  caption: string;
}

export function SignatureClefs({ keySig, caption }: SignatureClefsProps) {
  const key = parseKeyId(keySig);
  return (
    <div role="group" aria-label={caption} className={styles.example}>
      <div className={styles.widgetRow}>
        {CLEFS.map((clef) => (
          <div key={clef}>
            <LabelledStaff
              clef={clef}
              columns={[]}
              keySignature={key}
              width={200}
              label={`The key signature of ${formatKey(key)}, ${clef} clef`}
            />
            <p className={styles.caption}>{capitalise(clef)} clef</p>
          </div>
        ))}
      </div>
      <p className={styles.caption}>{caption}</p>
    </div>
  );
}
