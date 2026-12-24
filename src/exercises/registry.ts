/**
 * Every generator, by id. Drill JSON names one of these in its "generator" field.
 * Add a new question type here after writing it in `generators/`.
 */
import type { Generator } from './framework/types';
import { cadenceGenerator } from './generators/cadence';
import { embellishGenerator } from './generators/embellish';
import { chordGenerator } from './generators/chord';
import { chordAnalysisGenerator } from './generators/chordAnalysis';
import { chromaticGenerator } from './generators/chromatic';
import { counterpointGenerator } from './generators/counterpoint';
import { enharmonicGenerator } from './generators/enharmonic';
import { harmonicDictationGenerator } from './generators/harmonicDictation';
import { intervalGenerator } from './generators/interval';
import { keySignatureGenerator } from './generators/keySignature';
import { intervalInversionGenerator } from './generators/intervalInversion';
import { intervalSizeGenerator } from './generators/intervalSize';
import { keyRelationGenerator } from './generators/keyRelation';
import { markingGenerator } from './generators/marking';
import { stepGenerator } from './generators/step';
import { melodicDictationGenerator } from './generators/melodicDictation';
import { meterGenerator } from './generators/meter';
import { modulationGenerator } from './generators/modulation';
import { noteGenerator } from './generators/note';
import { noteValueGenerator } from './generators/noteValue';
import { rhythmErrorsGenerator } from './generators/rhythmErrors';
import { rhythmHearingGenerator } from './generators/rhythmHearing';
import { rhythmTapGenerator } from './generators/rhythmTap';
import { rhythmWriteGenerator } from './generators/rhythmWrite';
import { figuredBassGenerator } from './generators/figuredBass';
import { fugueGenerator } from './generators/fugue';
import { motiveGenerator } from './generators/motive';
import { nctGenerator } from './generators/nct';
import { phraseGenerator } from './generators/phrase';
import { popFormGenerator } from './generators/popForm';
import { textureGenerator } from './generators/texture';
import { contrastGenerator } from './generators/contrast';
import { smallFormGenerator } from './generators/smallForm';
import { largeFormGenerator } from './generators/largeForm';
import { jazzChordGenerator } from './generators/jazzChord';
import { jazzVoicingGenerator } from './generators/jazzVoicing';
import { jazzProgressionGenerator } from './generators/jazzProgression';
import { chordScaleGenerator } from './generators/chordScale';
import { sonorityGenerator } from './generators/sonority';
import { pcSetFormGenerator } from './generators/pcSetForm';
import { setClassGenerator } from './generators/setClass';
import { setOperationGenerator } from './generators/setOperation';
import { rowFormGenerator } from './generators/rowForm';
import { rowWriteGenerator } from './generators/rowWrite';
import { processGenerator } from './generators/process';
import { functionGenerator } from './generators/harmonicFunction';
import { progressionGenerator } from './generators/progression';
import { romanGenerator } from './generators/roman';
import { secondaryGenerator } from './generators/secondary';
import { sixFourGenerator } from './generators/sixFour';
import { scaleGenerator } from './generators/scale';
import { scaleDegreeGenerator } from './generators/scaleDegree';
import { sightReadingGenerator } from './generators/sightReading';
import { voiceLeadingGenerator } from './generators/voiceLeading';

export const GENERATORS: ReadonlyMap<string, Generator> = new Map<string, Generator>(
  [
    noteGenerator,
    enharmonicGenerator,
    stepGenerator,
    keySignatureGenerator,
    keyRelationGenerator,
    intervalSizeGenerator,
    intervalInversionGenerator,
    scaleGenerator,
    intervalGenerator,
    sightReadingGenerator,
    scaleDegreeGenerator,
    chordGenerator,
    chordAnalysisGenerator,
    romanGenerator,
    cadenceGenerator,
    meterGenerator,
    noteValueGenerator,
    rhythmErrorsGenerator,
    markingGenerator,
    rhythmHearingGenerator,
    rhythmTapGenerator,
    rhythmWriteGenerator,
    melodicDictationGenerator,
    functionGenerator,
    progressionGenerator,
    harmonicDictationGenerator,
    figuredBassGenerator,
    sixFourGenerator,
    secondaryGenerator,
    chromaticGenerator,
    modulationGenerator,
    voiceLeadingGenerator,
    embellishGenerator,
    counterpointGenerator,
    fugueGenerator,
    nctGenerator,
    motiveGenerator,
    phraseGenerator,
    popFormGenerator,
    textureGenerator,
    contrastGenerator,
    smallFormGenerator,
    largeFormGenerator,
    jazzChordGenerator,
    jazzVoicingGenerator,
    jazzProgressionGenerator,
    chordScaleGenerator,
    sonorityGenerator,
    pcSetFormGenerator,
    setClassGenerator,
    setOperationGenerator,
    rowFormGenerator,
    rowWriteGenerator,
    processGenerator,
  ].map((g) => [g.id, g as Generator]),
);
