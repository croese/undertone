/**
 * Form examples for book ch. 24–25 (M8d; DECISIONS "M8 decisions", "M8d decisions"): original pieces in each form,
 * built from the M8b phrase openings and endings and played in the app (`exercises/forms.ts` reads their text),
 * and timelines of named public-domain works (sections, bars and keys only: nothing transcribed), with the
 * source of every bar number.
 */

export interface FormPieceData {
  id: string;
  /** The form in sections and phrases (see `exercises/forms.ts`). */
  text: string;
  /** A large form, written without its score by default. */
  large?: boolean;
}

/** Original pieces, all in C major as written (the widget moves them to any major key). */
export const FORM_PIECES: readonly FormPieceData[] = [
  // ch. 24: binary and ternary
  {
    id: 'sectional-binary',
    text: 'A:: step-down/hc-plain step-down/pac-passing | B:: long-short/hc-climb dotted-fall/pac-turn',
  },
  {
    id: 'continuous-binary',
    text: 'A:: step-down/hc-plain dotted-fall/hc-third | B:: long-short/iac-third high-sigh/pac-six-four',
  },
  {
    id: 'balanced-binary',
    text: 'A:: step-down/hc-plain dotted-fall/pac-turn@V | B:: long-short@V/hc-climb@I high-sigh/pac-turn',
  },
  {
    id: 'rounded-binary',
    text: 'A:: step-down/hc-plain step-down/pac-passing@V | B:: long-short@V/hc-third@I step-down/pac-six-four',
  },
  {
    id: 'simple-binary',
    text: 'A:: step-down/hc-plain dotted-fall/pac-turn@V | B:: long-short@V/hc-plain@I high-sigh/pac-six-four',
  },
  {
    id: 'ternary',
    text: 'A:: step-down/hc-plain step-down/pac-passing | B: long-short@IV/hc-climb high-sigh@IV/pac-turn | A: step-down/hc-plain step-down/pac-passing',
  },
  {
    id: 'short-middle',
    text: 'A:: step-down/hc-plain step-down/pac-passing | B:: long-short/hc-climb step-down/pac-passing',
  },
  {
    id: 'compound-ternary',
    text: [
      'A=A:: step-down/hc-plain step-down/pac-passing@V',
      'A=A:: long-short@V/hc-third@I step-down/pac-six-four',
      'B=B:: high-sigh@IV/hc-plain high-sigh@IV/pac-turn',
      'B=B:: dotted-fall@IV/hc-climb high-sigh@IV/pac-turn',
      'A=A again: step-down/hc-plain step-down/pac-passing@V',
      'A=A again: long-short@V/hc-third@I step-down/pac-six-four',
    ].join(' | '),
  },
  // ch. 25: sonata and rondo
  {
    id: 'sonata',
    large: true,
    text: [
      'A=Exposition: step-down/hc-plain step-down/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb@V',
      'B=Secondary theme: long-short@V/hc-third high-sigh@V/pac-turn',
      'K=Closing: dotted-fall@V/pac-six-four',
      'Dev=Development: step-down@vi/hc-climb long-short@ii/hc-climb@I',
      'A=Recapitulation: step-down/hc-plain step-down/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb',
      'B=Secondary theme: long-short/hc-third high-sigh/pac-turn',
      'K=Closing: dotted-fall/pac-six-four',
    ].join(' | '),
  },
  {
    id: 'sonatina',
    large: true,
    text: [
      'A=Exposition: step-down/hc-plain step-down/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb@V',
      'B=Secondary theme: long-short@V/hc-third high-sigh@V/pac-turn',
      'R=Retransition: dotted-fall@V/hc-plain@I',
      'A=Recapitulation: step-down/hc-plain step-down/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb',
      'B=Secondary theme: long-short/hc-third high-sigh/pac-turn',
    ].join(' | '),
  },
  {
    id: 'monothematic',
    large: true,
    text: [
      'A=Exposition: step-down/hc-plain step-down/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb@V',
      'B=Secondary theme: step-down@V/hc-plain step-down@V/pac-turn',
      'Dev=Development: step-down@vi/hc-third step-down@IV/hc-climb@I',
      'A=Recapitulation: step-down/hc-plain step-down/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb',
      'B=Secondary theme: step-down/hc-plain step-down/pac-turn',
    ].join(' | '),
  },
  {
    id: 'five-part-rondo',
    large: true,
    text: [
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb@V',
      'B=Episode 1: long-short@V/hc-third dotted-fall@V/pac-turn',
      'R=Retransition: rising-arpeggio@V/hc-climb@I',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'C=Episode 2: step-down@vi/hc-plain step-down@vi/pac-turn',
      'R=Retransition: dotted-fall@vi/hc-plain@I',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
    ].join(' | '),
  },
  {
    id: 'seven-part-rondo',
    large: true,
    text: [
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb@V',
      'B=Episode 1: long-short@V/hc-third dotted-fall@V/pac-turn',
      'R=Retransition: rising-arpeggio@V/hc-climb@I',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'C=Episode 2: step-down@IV/hc-plain step-down@IV/pac-turn',
      'R=Retransition: dotted-fall@IV/hc-plain@I',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'B=Episode 1, in the tonic: long-short/hc-third dotted-fall/pac-turn',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
    ].join(' | '),
  },
  {
    id: 'sonata-rondo',
    large: true,
    text: [
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'T=Transition: rising-arpeggio/hc-climb@V',
      'B=Episode 1: long-short@V/hc-third dotted-fall@V/pac-turn',
      'R=Retransition: rising-arpeggio@V/hc-climb@I',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'Dev=Development: long-short@vi/hc-plain high-sigh@ii/hc-climb@I',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
      'B=Episode 1, in the tonic: long-short/hc-third dotted-fall/pac-turn',
      'A=Refrain: high-sigh/hc-plain high-sigh/pac-passing',
    ].join(' | '),
  },
];

export const formPiece = (id: string) => FORM_PIECES.find((p) => p.id === id);

/** A section of a named work: its label, first and last bar, key, and what it does. */
export interface WorkSection {
  label: string;
  /** Drawn in the timeline's box when the label is too long for it: "P", "TR". */
  short?: string;
  from: number;
  to: number;
  key?: string;
  /** More about it: where it modulates, how it ends. */
  detail?: string;
  /** Which row: the large sections, or the themes and links inside them. */
  row: 'sections' | 'themes';
}

export interface NamedWork {
  id: string;
  composer: string;
  title: string;
  form: string;
  sections: readonly WorkSection[];
  /** Where the bar numbers come from. */
  source: { name: string; url: string };
  /** The score (and recordings) on IMSLP. */
  score: string;
  /** What the timeline leaves out or merges, and why. */
  note?: string;
}

const OMT =
  'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/03%3A_Form';

export const NAMED_WORKS: readonly NamedWork[] = [
  {
    id: 'mozart-k310-i',
    composer: 'Wolfgang Amadeus Mozart',
    title: 'Piano Sonata in A minor, K. 310, I. Allegro maestoso (1778)',
    form: 'Sonata form',
    sections: [
      { label: 'Exposition', from: 1, to: 49, row: 'sections' },
      { label: 'Development', from: 50, to: 79, row: 'sections' },
      { label: 'Recapitulation', from: 80, to: 133, row: 'sections' },
      { label: 'Primary theme', short: 'P', from: 1, to: 8, key: 'A minor', row: 'themes' },
      {
        label: 'Transition',
        short: 'TR',
        from: 9,
        to: 22,
        detail: 'modulates to C major',
        row: 'themes',
      },
      {
        label: 'Secondary theme',
        short: 'S',
        from: 23,
        to: 44,
        key: 'C major (III)',
        row: 'themes',
      },
      { label: 'Closing', short: 'C', from: 45, to: 49, key: 'C major', row: 'themes' },
      {
        label: 'Development',
        from: 50,
        to: 79,
        detail: 'begins in C major; a half cadence in A minor at bar 74',
        row: 'themes',
      },
      { label: 'Primary theme', short: 'P', from: 80, to: 87, key: 'A minor', row: 'themes' },
      { label: 'Transition', short: 'TR', from: 88, to: 103, key: 'A minor', row: 'themes' },
      {
        label: 'Secondary theme',
        short: 'S',
        from: 104,
        to: 128,
        key: 'A minor',
        row: 'themes',
      },
      {
        label: 'Closing',
        short: 'C',
        from: 129,
        to: 133,
        key: 'A minor',
        row: 'themes',
      },
    ],
    source: { name: 'Open Music Theory 2e, 3.8 "Sonata Form"', url: `${OMT}/3.08%3A_Sonata_Form` },
    score:
      'https://imslp.org/wiki/Piano_Sonata_No.8_in_A_minor,_K.310/300d_(Mozart,_Wolfgang_Amadeus)',
    note: 'The source compares bars 16–22 with bars 97–103 and puts the essential structural closure (ESC) at bar 129, so the recapitulation’s secondary theme starts at about bar 104 and the closing at bar 129.',
  },
  {
    id: 'park-op7-iii',
    composer: 'Maria Hester Park',
    title: 'Piano Sonata in C major, Op. 7, III (1790s)',
    form: 'Five-part rondo',
    sections: [
      { label: 'A', from: 1, to: 26, key: 'C major', row: 'sections' },
      { label: 'B', from: 27, to: 72, key: 'G major', row: 'sections' },
      { label: 'A', from: 73, to: 98, key: 'C major', row: 'sections' },
      { label: 'C', from: 99, to: 140, key: 'A minor', row: 'sections' },
      { label: 'A', from: 141, to: 166, key: 'C major', row: 'sections' },
      { label: 'Refrain', short: 'A', from: 1, to: 26, row: 'themes' },
      {
        label: 'Transition',
        short: 'TR',
        from: 27,
        to: 44,
        detail: 'modulates to G major',
        row: 'themes',
      },
      { label: 'Episode 1', short: 'B', from: 45, to: 54, row: 'themes' },
      { label: 'Suffix, retransition', short: 'RT', from: 55, to: 72, row: 'themes' },
      { label: 'Refrain', short: 'A', from: 73, to: 98, row: 'themes' },
      { label: 'Episode 2', short: 'C', from: 99, to: 132, row: 'themes' },
      { label: 'Retransition', short: 'RT', from: 133, to: 140, row: 'themes' },
      { label: 'Refrain', short: 'A', from: 141, to: 166, row: 'themes' },
    ],
    source: { name: 'Open Music Theory 2e, 3.9 "Rondo"', url: `${OMT}/3.09%3A_Rondo` },
    score: 'https://imslp.org/wiki/Piano_Sonata_in_C_major,_Op.7_(Park,_Maria_Hester)',
    note: 'Episode 1’s suffix becomes a retransition around bar 71, and episode 2 leads into one around bar 135, so where they begin is approximate. The last refrain is a complete repeat of the first, 26 bars from bar 141.',
  },
  {
    id: 'beethoven-op13-iii',
    composer: 'Ludwig van Beethoven',
    title: 'Piano Sonata No. 8 in C minor, Op. 13 "Pathétique", III. Rondo: Allegro (1798)',
    form: 'Sonata rondo (A B A C A B A, coda)',
    sections: [
      { label: 'A', from: 1, to: 17, key: 'C minor', row: 'sections' },
      { label: 'B', from: 18, to: 61, key: 'E♭ major', row: 'sections' },
      { label: 'A', from: 62, to: 78, key: 'C minor', row: 'sections' },
      { label: 'C', from: 79, to: 120, key: 'A♭ major', row: 'sections' },
      { label: 'A', from: 121, to: 128, key: 'C minor', row: 'sections' },
      { label: 'B', from: 129, to: 170, key: 'C major', row: 'sections' },
      { label: 'A', from: 171, to: 182, key: 'C minor', row: 'sections' },
      { label: 'Coda', from: 183, to: 210, key: 'C minor', row: 'sections' },
      { label: 'Refrain', short: 'A', from: 1, to: 17, row: 'themes' },
      {
        label: 'Transition, episode 1',
        short: 'TR, B',
        from: 18,
        to: 51,
        detail: 'a PAC in E♭ major at bar 51',
        row: 'themes',
      },
      {
        label: 'Suffix, retransition',
        short: 'RT',
        from: 52,
        to: 61,
        detail: 'the dominant arrives at bar 58',
        row: 'themes',
      },
      { label: 'Refrain', short: 'A', from: 62, to: 78, row: 'themes' },
      { label: 'Episode 2', short: 'C', from: 79, to: 120, row: 'themes' },
      { label: 'Refrain (8 bars)', short: 'A', from: 121, to: 128, row: 'themes' },
      { label: 'Transition, episode 1', short: 'TR, B', from: 129, to: 170, row: 'themes' },
      { label: 'Refrain', short: 'A', from: 171, to: 182, row: 'themes' },
      { label: 'Coda', from: 183, to: 210, row: 'themes' },
    ],
    source: { name: 'Open Music Theory 2e, 3.9 "Rondo"', url: `${OMT}/3.09%3A_Rondo` },
    score: 'https://imslp.org/wiki/Piano_Sonata_No.8,_Op.13_(Beethoven,_Ludwig_van)',
    note: 'Where episode 1 begins isn’t fixed (the transition becomes it: bar 25, 33, 37 or 44), so the transition and episode share a span. Episode 1 comes back in C major, the tonic’s major, as a secondary theme does in a recapitulation: one reason the movement is called a sonata rondo.',
  },
  {
    id: 'mozart-k183-iii',
    composer: 'Wolfgang Amadeus Mozart',
    title: 'Symphony No. 25 in G minor, K. 183, III. Menuetto (1773)',
    form: 'Rounded binary',
    sections: [
      { label: 'First reprise', from: 1, to: 12, row: 'sections' },
      { label: 'Second reprise', from: 13, to: 36, row: 'sections' },
      { label: 'A', from: 1, to: 12, row: 'themes' },
      { label: 'B', from: 13, to: 20, detail: 'ends with a half cadence, bar 20', row: 'themes' },
      { label: 'A′', from: 21, to: 36, row: 'themes' },
    ],
    source: { name: 'Open Music Theory 2e, 3.6 "Binary Form"', url: `${OMT}/3.06%3A_Binary_Form` },
    score:
      'https://imslp.org/wiki/Symphony_No.25_in_G_minor,_K.183/173dB_(Mozart,_Wolfgang_Amadeus)',
  },
  {
    id: 'rachmaninoff-op3-2',
    composer: 'Sergei Rachmaninoff',
    title: 'Prelude in C-sharp minor, Op. 3 No. 2 (1892)',
    form: 'Ternary',
    sections: [
      { label: 'A', from: 1, to: 13, row: 'sections' },
      { label: 'B', from: 14, to: 42, row: 'sections' },
      { label: 'A', from: 45, to: 61, row: 'sections' },
    ],
    source: {
      name: 'Music Theory for the 21st-Century Classroom, §24.7 (its figures)',
      url: 'https://musictheory.pugetsound.edu/mt21c/TernaryForm.html',
    },
    score: 'https://imslp.org/wiki/Morceaux_de_fantaisie,_Op.3_(Rachmaninoff,_Sergei)',
    note: 'The book’s figures show bars 1–13, 14–42 and 45–61; it doesn’t assign bars 43–44 to either section, so the timeline leaves them blank.',
  },
];

export const namedWork = (id: string) => NAMED_WORKS.find((w) => w.id === id);
