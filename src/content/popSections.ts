/**
 * Sections for the pop-form sketches (book ch. 12, M8b; DECISIONS "M8b decisions"), as data, read by
 * `exercises/popSketch.ts`: chords a bar (Roman numerals; "ii-V" splits a bar) and a melody in C major, moved to
 * other keys by scale degree. All written for Undertone; no real song is quoted. The sets go together: a verse,
 * pre-chorus, chorus and bridge of one song, the A, B and C of a 32-bar tune.
 *
 * Melodies put a chord tone on every strong beat; choruses carry the hook, higher and more repetitive than the
 * verse. `comp` is how the accompaniment plays the chords (`exercises/popSketch.ts`), which helps sections
 * sound different even when they share their chords.
 */
import type { SectionKind } from '../engine/popForm';

export type CompPattern = 'halves' | 'quarters' | 'wholes' | 'offbeats' | 'shuffle';

export interface PopSectionData {
  id: string;
  kind: SectionKind;
  /** The song or tune it belongs to: sections of one set are used together. */
  set: string;
  bars: string;
  melody: string;
  comp: CompPattern;
  /** Played with dominant 7ths (the blues). */
  sevenths?: boolean;
}

export const POP_SECTION_DATA: readonly PopSectionData[] = [
  // A contrasting verse–chorus song: the verse on vi, the chorus on I.
  {
    id: 'night-drive-verse',
    kind: 'verse',
    set: 'night-drive',
    bars: 'vi IV I V vi IV I V',
    melody:
      'A4/q A4/q A4/8 G4/8 A4/q C5/q A4/q F4/h G4/q G4/q G4/8 E4/8 G4/q B4/h. r/q ' +
      'A4/q A4/q A4/8 G4/8 A4/q C5/q A4/q F4/q A4/q G4/q E4/q G4/q C5/q B4/h. r/q',
    comp: 'halves',
  },
  {
    id: 'night-drive-prechorus',
    kind: 'prechorus',
    set: 'night-drive',
    bars: 'ii IV ii V',
    melody: 'F4/q F4/q A4/q F4/q A4/q A4/q C5/q A4/q D5/q D5/q F5/q D5/q B4/h D5/h',
    comp: 'quarters',
  },
  {
    id: 'night-drive-chorus',
    kind: 'chorus',
    set: 'night-drive',
    bars: 'I V vi IV I V IV-V I',
    melody:
      'E5/q. D5/8 C5/h D5/q. C5/8 B4/h C5/q. B4/8 A4/h A4/q C5/q C5/h ' +
      'E5/q. D5/8 C5/h D5/q. C5/8 B4/h A4/q C5/q B4/q D5/q C5/w',
    comp: 'offbeats',
  },
  {
    id: 'night-drive-bridge',
    kind: 'bridge',
    set: 'night-drive',
    bars: 'IV V iii vi IV V IV V',
    melody:
      'F5/h C5/h D5/h B4/h E5/h B4/h C5/w A4/q C5/q F5/q C5/q B4/q D5/q G5/q D5/q A4/h C5/h B4/h. r/q',
    comp: 'wholes',
  },
  // A simple verse–chorus song: the same four chords throughout.
  {
    id: 'same-four-verse',
    kind: 'verse',
    set: 'same-four',
    bars: 'I V vi IV I V vi IV',
    melody:
      'E4/8 E4/8 E4/q G4/q E4/q D4/8 D4/8 D4/q G4/q D4/q E4/8 E4/8 E4/q A4/q E4/q F4/q A4/q F4/h ' +
      'E4/8 E4/8 E4/q G4/q C5/q B4/q G4/q D4/h C5/q A4/q E4/h F4/h. r/q',
    comp: 'halves',
  },
  {
    id: 'same-four-chorus',
    kind: 'chorus',
    set: 'same-four',
    bars: 'I V vi IV I V vi IV',
    melody:
      'G5/q E5/q C5/h D5/q B4/q G4/h A4/q C5/q E5/h F5/h C5/h ' +
      'G5/q E5/q C5/h D5/q B4/q G4/h A4/q C5/q E5/q C5/q C5/w',
    comp: 'offbeats',
  },
  // Another simple verse–chorus song: the verse low and wordy, the chorus high, on the same chords.
  {
    id: 'porch-light-verse',
    kind: 'verse',
    set: 'porch-light',
    bars: 'I vi IV V I vi IV V',
    melody:
      'C4/8 C4/8 E4/q G4/q E4/q C4/8 C4/8 E4/q A4/q E4/q F4/8 F4/8 A4/q C5/q A4/q G4/h. r/q ' +
      'E4/8 E4/8 G4/q C5/q G4/q E4/8 E4/8 A4/q C5/q A4/q F4/q A4/q A4/q F4/q D4/h. r/q',
    comp: 'quarters',
  },
  {
    id: 'porch-light-chorus',
    kind: 'chorus',
    set: 'porch-light',
    bars: 'I vi IV V I vi IV V',
    melody:
      'G5/q G5/q E5/h E5/q E5/q C5/h C5/q D5/q F5/q E5/q D5/h B4/h ' +
      'G5/q G5/q E5/h E5/q G5/q E5/h F5/q E5/q C5/h B4/h. r/q',
    comp: 'offbeats',
  },
  // A 32-bar AABA tune.
  {
    id: 'evening-a',
    kind: 'a',
    set: 'evening',
    bars: 'I vi ii V I vi ii-V I',
    melody:
      'C5/q. D5/8 E5/h E5/q. D5/8 C5/q A4/q F5/q. E5/8 D5/h D5/q B4/q G4/h ' +
      'C5/q. D5/8 E5/h E5/q. D5/8 C5/q A4/q F4/q A4/q G4/q B4/q C5/w',
    comp: 'halves',
  },
  {
    id: 'evening-b',
    kind: 'b',
    set: 'evening',
    bars: 'IV IV I I ii ii V V',
    melody:
      'A4/q A4/q C5/q F5/q F5/h C5/h E5/q E5/q G5/q E5/q C5/w ' +
      'D5/q D5/q F5/q D5/q A4/w B4/q B4/q D5/q B4/q G4/h. r/q',
    comp: 'wholes',
  },
  // Another AABA tune: a closed A, and a bridge that starts on vi and ends open on V.
  {
    id: 'harbor-a',
    kind: 'a',
    set: 'harbor',
    bars: 'I IV I V I IV V I',
    melody:
      'E5/h G5/q E5/q F5/h A4/q C5/q C5/q D5/q E5/q C5/q D5/w ' +
      'E5/h G5/q E5/q F5/h C5/q A4/q B4/q D5/q G4/q B4/q C5/w',
    comp: 'halves',
  },
  {
    id: 'harbor-b',
    kind: 'b',
    set: 'harbor',
    bars: 'vi vi IV IV ii ii V V',
    melody:
      'A4/q C5/q E5/h E5/q D5/q C5/h F4/q A4/q C5/h C5/q B4/q A4/h ' +
      'D5/q E5/q F5/h F5/q E5/q D5/h G4/q A4/q B4/h D5/h. r/q',
    comp: 'quarters',
  },
  // A 32-bar ABAC tune.
  {
    id: 'open-road-a',
    kind: 'a',
    set: 'open-road',
    bars: 'I I vi vi ii ii V V',
    melody:
      'G4/q C5/q E5/h E5/q D5/q C5/h A4/q C5/q E5/h E5/q D5/q C5/h ' +
      'F4/q A4/q D5/h D5/q C5/q A4/h G4/q B4/q D5/h D5/h. r/q',
    comp: 'halves',
  },
  {
    id: 'open-road-b',
    kind: 'b',
    set: 'open-road',
    bars: 'IV IV iii iii ii ii V V',
    melody:
      'A4/q C5/q F5/h F5/q E5/q C5/h B4/q E5/q G5/h G5/q F5/q E5/h ' +
      'D5/q F5/q A5/h A5/q G5/q F5/h G5/q D5/q B4/h D5/h. r/q',
    comp: 'quarters',
  },
  {
    id: 'open-road-c',
    kind: 'c',
    set: 'open-road',
    bars: 'IV IV I vi ii V I I',
    melody:
      'A4/q C5/q F5/h F5/q E5/q C5/h C5/q E5/q G5/h E5/q C5/q A4/h ' +
      'F4/q A4/q D5/h D5/q B4/q G4/h E5/q D5/q C5/h C5/w',
    comp: 'halves',
  },
  // Another ABAC tune: A ends open on V, B wanders through vi and ii, C closes on I.
  {
    id: 'skyline-a',
    kind: 'a',
    set: 'skyline',
    bars: 'I iii IV V I iii ii V',
    melody:
      'G4/q C5/q E5/h E5/q D5/q B4/h C5/q D5/q F5/h D5/w ' +
      'G4/q C5/q E5/h G5/q E5/q B4/h A4/q B4/q D5/h G4/h. r/q',
    comp: 'halves',
  },
  {
    id: 'skyline-b',
    kind: 'b',
    set: 'skyline',
    bars: 'vi vi ii ii IV IV V V',
    melody:
      'C5/q B4/q A4/h E5/q D5/q C5/h D5/q C5/q A4/h F5/q E5/q D5/h ' +
      'C5/q A4/q F4/h A4/q B4/q C5/h B4/q C5/q D5/h B4/h. r/q',
    comp: 'offbeats',
  },
  {
    id: 'skyline-c',
    kind: 'c',
    set: 'skyline',
    bars: 'IV V iii vi ii V I I',
    melody:
      'A4/q G4/q F4/h G4/q A4/q B4/h B4/q C5/q E5/h E5/q D5/q C5/h ' +
      'D5/q E5/q F5/h D5/q C5/q B4/h C5/q D5/q E5/h C5/w',
    comp: 'halves',
  },
  // A 12-bar blues, with the blue 3rd (E♭ against E) in the riff.
  {
    id: 'low-down-blues',
    kind: 'blues',
    set: 'low-down',
    bars: 'I I I I IV IV I I V IV I I',
    melody:
      'C5/q E♭5/8 E5/8 G5/q E5/q C5/h r/h B♭4/q C5/q E♭5/8 E5/8 C5/q C5/h r/h ' +
      'C5/q E♭5/8 F5/8 A5/q F5/q C5/h r/h C5/q E♭5/8 E5/8 G5/q E5/q C5/h r/h ' +
      'D5/q F5/q G5/q B4/q A4/q C5/q E♭5/q C5/q C5/q E♭5/8 E5/8 C5/q G4/q C5/h r/h',
    comp: 'shuffle',
    sevenths: true,
  },
];
