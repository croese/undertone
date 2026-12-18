/**
 * Building blocks for phrases (book ch. 13, M8b; DECISIONS "M8b decisions"), as data, read by
 * `exercises/phrases.ts`. A phrase is four bars of 4/4: a two-bar opening, then a two-bar ending that closes with
 * a cadence. Phrases with the same opening begin alike (a, a′); a different opening makes a different phrase
 * (b). All written for Undertone in C major, none a quotation, and moved to other keys by scale degree.
 *
 * Each opening ends on a tonic chord, so any ending can follow it; which pairs a piece may use is checked when
 * it's built (no parallel 5ths or octaves against the bass, no melodic 7ths, the leading tone rising).
 */
import type { Cadence } from '../engine/phrase';

export interface PhraseOpeningData {
  id: string;
  /** Two bars of melody, C major. */
  melody: string;
  /** Its chords, two bars, ending on I or vi. */
  harmony: string;
}

export interface PhraseEndingData {
  id: string;
  cadence: Cadence;
  melody: string;
  harmony: string;
}

export const PHRASE_OPENINGS: readonly PhraseOpeningData[] = [
  {
    id: 'step-down',
    melody: 'E5/q D5/q C5/q F5/q D5/q B4/q C5/q E5/q',
    harmony: 'I/h IV/h V/h I/h',
  },
  { id: 'rising-arpeggio', melody: 'G4/q C5/q E5/q G5/q F5/q D5/q E5/h', harmony: 'I/w V7/h I/h' },
  {
    id: 'dotted-fall',
    melody: 'C5/q. B4/8 A4/q E5/q F5/q C5/q E5/h',
    harmony: 'I/h vi/h IV/h I/h',
  },
  { id: 'long-short', melody: 'C5/h. E5/q D5/h C5/h', harmony: 'I/w V/h vi/h' },
  { id: 'high-sigh', melody: 'G5/q. F5/8 E5/q C5/q C5/q F5/q E5/h', harmony: 'I/w IV/h I/h' },
];

export const PHRASE_ENDINGS: readonly PhraseEndingData[] = [
  {
    id: 'pac-passing',
    cadence: 'pac',
    melody: 'F5/q E5/q D5/q B4/q C5/w',
    harmony: 'ii6/h V/h I/w',
  },
  { id: 'pac-turn', cadence: 'pac', melody: 'C5/q A4/q B4/q D5/q C5/w', harmony: 'IV/h V7/h I/w' },
  { id: 'pac-six-four', cadence: 'pac', melody: 'E5/h D5/h C5/w', harmony: 'I6/4/h V/h I/w' },
  { id: 'iac-third', cadence: 'iac', melody: 'C5/q A4/q B4/q D5/q E5/w', harmony: 'IV/h V/h I/w' },
  { id: 'iac-fifth', cadence: 'iac', melody: 'F5/q D5/q D5/q G5/q G5/w', harmony: 'ii/h V/h I/w' },
  // vi, not IV, before V⁶: IV's F leaps to B, an augmented 4th, in the bass (PR 21 review).
  { id: 'iac-inverted', cadence: 'iac', melody: 'E5/q C5/q D5/h C5/w', harmony: 'vi/h V6/h I/w' },
  { id: 'hc-plain', cadence: 'hc', melody: 'E5/q C5/q A4/q C5/q B4/w', harmony: 'I/h IV/h V/w' },
  { id: 'hc-climb', cadence: 'hc', melody: 'A4/q C5/q D5/q F5/q D5/w', harmony: 'IV/h ii6/h V/w' },
  { id: 'hc-third', cadence: 'hc', melody: 'C5/q E5/q D5/q A4/q B4/w', harmony: 'vi/h ii/h V/w' },
  { id: 'pc-amen', cadence: 'pc', melody: 'A4/q C5/q F5/q A4/q G4/w', harmony: 'IV/w I/w' },
  {
    id: 'dc-surprise',
    cadence: 'dc',
    melody: 'C5/q A4/q B4/q D5/q C5/w',
    harmony: 'IV/h V/h vi/w',
  },
];
