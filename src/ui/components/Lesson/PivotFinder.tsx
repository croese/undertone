/**
 * Lesson widget, ch. 22–23 (PLAN §8: pivot-chord finder; DECISIONS.md "M6c decisions"). Pick two keys and
 * see every chord with a name in both (engine `pivotChords`): diatonic pivots first (book §22.4), then
 * chromatic ones (§22.6) and enharmonic ones (ch. 23: V7 = Ger+6, a diminished seventh or an augmented
 * triad respelled). Choose one to hear a short modulation through it (engine `pivotModulation`), see it on
 * the grand staff with the pivot's two numerals, and open it in the progression builder.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useServices } from '../../../app/useServices';
import { formatKey, type KeyContext, keyId, sameKey } from '../../../engine/key';
import {
  isCloselyRelated,
  keyRelation,
  type Pivot,
  pivotChords,
  type PivotKind,
  pivotModulation,
  pivotText,
} from '../../../engine/modulation';
import { pitchToMidi } from '../../../engine/pitch';
import { Button } from '../Button';
import { keyFromProp } from './keyFromProp';
import { KeyPicker } from './KeyPicker';
import { LabelledStaff } from './LabelledStaff';
import { stepLengths, voicedProgression } from './voicedProgression';
import styles from './Lesson.module.css';

const KIND_NAMES: Record<PivotKind, string> = {
  diatonic: 'Diatonic pivots (a chord of both keys)',
  chromatic: 'Chromatic pivots (borrowed, secondary or Neapolitan in one key)',
  enharmonic: 'Enharmonic pivots (the same sound, spelled another way)',
};

const pivotId = (p: Pivot) => `${p.from.text}=${p.to.text}`;

export interface PivotFinderProps {
  /** The keys to start with, e.g. "C-major" and "G-major". */
  from?: string;
  to?: string;
  /** Which kinds of pivot to list (all by default): "diatonic", "diatonic chromatic", … */
  kinds?: string;
}

export function PivotFinder({ from: fromProp, to: toProp = 'G-major', kinds }: PivotFinderProps) {
  const { audio } = useServices();
  const [from, setFrom] = useState(() => keyFromProp(fromProp));
  const [to, setTo] = useState(() => keyFromProp(toProp));
  const shown = (kinds?.split(/\s+/) ?? ['diatonic', 'chromatic', 'enharmonic']).filter(
    (k): k is PivotKind => k in KIND_NAMES,
  );
  const pivots = sameKey(from, to)
    ? []
    : pivotChords(from, to, { enharmonic: shown.includes('enharmonic') }).filter((p) =>
        shown.includes(p.kind),
      );
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = pivots.find((p) => pivotId(p) === chosenId) ?? pivots[0];
  const text = chosen ? pivotModulation(from, to, chosen) : '';
  const voiced = chosen ? voicedProgression([text], from) : null;
  const relation = keyRelation(from, to);

  const play = (p: Pivot | undefined) => {
    const v = p ? voicedProgression([pivotModulation(from, to, p)], from) : null;
    if (!v) return;
    audio.playSteps(
      v.voiced.map((c) => c.map(pitchToMidi)),
      stepLengths(v.voiced.length),
    );
  };
  const changeKeys = (f: KeyContext, t: KeyContext) => {
    setFrom(f);
    setTo(t);
    setChosenId(null);
  };

  return (
    <section className={styles.widget} aria-label="Pivot-chord finder">
      <h3>Try it: find a pivot chord</h3>
      <div className={styles.controls}>
        <KeyPicker
          label="From"
          value={from}
          onChange={(k) => {
            changeKeys(k, to);
          }}
        />
        <KeyPicker
          label="To"
          value={to}
          onChange={(k) => {
            changeKeys(from, k);
          }}
        />
        <Button
          onClick={() => {
            play(chosen);
          }}
          disabled={!chosen}
        >
          ▶ Play
        </Button>
      </div>
      <p className={styles.facts} data-testid="relation">
        {sameKey(from, to)
          ? 'Choose two different keys.'
          : `${formatKey(to)} is ${relation.name}${relation.numeral ? ` (${relation.numeral})` : ''} of ${formatKey(from)}: ${
              isCloselyRelated(from, to)
                ? 'a closely related key, its signature one accidental away at most.'
                : 'not closely related.'
            }`}
      </p>
      {shown.map((kind) => {
        const ofKind = pivots.filter((p) => p.kind === kind);
        if (sameKey(from, to)) return null;
        return (
          <div key={kind} className={styles.controls} role="group" aria-label={KIND_NAMES[kind]}>
            <span>{KIND_NAMES[kind]}:</span>
            {ofKind.length === 0 ? (
              <span>none</span>
            ) : (
              ofKind.map((p) => (
                <Button
                  key={pivotId(p)}
                  pressed={p === chosen}
                  aria-label={pivotText(from, to, p)}
                  onClick={() => {
                    setChosenId(pivotId(p));
                    play(p);
                  }}
                >
                  {p.from.text} = {p.to.text} ({p.toChord.symbol})
                </Button>
              ))
            )}
          </div>
        );
      })}
      {chosen && voiced ? (
        <div className={styles.widgetRow}>
          <LabelledStaff
            key={`${keyId(from)}-${keyId(to)}-${pivotId(chosen)}`}
            clef="grand"
            keySignature={from}
            columns={voiced.voiced}
            under={voiced.labels}
            width={Math.max(340, 110 + 70 * voiced.voiced.length)}
            label={`${text}: ${voiced.text}`}
          />
          <ul className={styles.steps} aria-label="The pivot">
            <li>{pivotText(from, to, chosen)}.</li>
            <li>
              The modulation: <code>{text}</code>.
            </li>
            <li>
              <Link to={`/sandbox?tab=progression&text=${encodeURIComponent(text)}`}>
                Open it in the progression builder
              </Link>
            </li>
          </ul>
        </div>
      ) : null}
    </section>
  );
}
