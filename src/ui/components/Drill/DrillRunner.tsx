/**
 * Runs one drill session: progress, prompt, the answer input for the question's kind, feedback, and
 * `onFinish` with the final state once the last feedback is dismissed. The checking and ramping all
 * live in exercises/framework/session.ts; this only draws them.
 */
import { useEffect, useRef } from 'react';
import type { SessionPlan, SessionState } from '../../../exercises/framework/session';
import type { Answer, Question } from '../../../exercises/framework/types';
import { useInputStore } from '../../../state/inputStore';
import { BassNumeralsAnswer } from './BassNumeralsAnswer';
import { ChoiceAnswer } from './ChoiceAnswer';
import { FeedbackPanel } from './FeedbackPanel';
import { KeySignatureAnswer } from './KeySignatureAnswer';
import { MelodyAnswer } from './MelodyAnswer';
import { MODE_INFO } from './modes';
import { NumbersAnswer } from './NumbersAnswer';
import { PlayAnswer } from './PlayAnswer';
import { playRange } from './playRange';
import { PromptView } from './PromptView';
import { RhythmAnswer } from './RhythmAnswer';
import { SatbAnswer } from './SatbAnswer';
import { CounterpointAnswer } from './CounterpointAnswer';
import { StaffAnswer } from './StaffAnswer';
import { StepsAnswer } from './StepsAnswer';
import { TapAnswer } from './TapAnswer';
import { useDrillSession } from './useDrillSession';
import styles from './Drill.module.css';

export function DrillRunner({
  plan,
  onFinish,
}: {
  plan: SessionPlan;
  onFinish: (state: SessionState) => void;
}) {
  const { state, answer, next, play, playing } = useDrillSession(plan);
  const finished = useRef(false);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });
  useEffect(() => {
    if (state.done && !finished.current) {
      finished.current = true;
      onFinishRef.current(state);
    }
  }, [state]);

  const { current: question, lastResult, records } = state;
  const answered = lastResult !== null;
  const number = answered ? records.length : records.length + 1;
  const tier = plan.drill.tiers[state.currentTier];
  const lastRecord = records.at(-1);

  // Play questions: scroll the on-screen piano to the octaves the answer needs (bass clef notes can be
  // well below where it opens). Whole octaves, C to C, so the exact notes aren't given away.
  const generator = plan.drill.generator;
  const focusKey = playRange(generator.solve(question))?.join(',') ?? '';
  useEffect(() => {
    const range = focusKey ? (focusKey.split(',').map(Number) as [number, number]) : null;
    useInputStore.getState().patch({ pianoFocus: range });
  }, [focusKey]);
  useEffect(
    () => () => {
      useInputStore.getState().patch({ pianoFocus: null });
    },
    [],
  );

  return (
    <div className={styles.runner}>
      <div className={styles.status}>
        <span>
          {MODE_INFO[plan.mode].name} · Question {number} of {plan.length}
        </span>
        <progress max={plan.length} value={records.length} aria-label="Session progress" />
        <span>
          Streak {state.streak}
          {state.currentTier > plan.tier && tier ? ` · Stretch: ${tier.label}` : ''}
        </span>
      </div>
      <PromptView
        prompt={question.prompt}
        title={plan.drill.title}
        playedAt={playing?.source === 'prompt' ? playing.origin : null}
        onPlay={(withContext) => {
          play(
            question.prompt.audio,
            withContext ? question.prompt.context : undefined,
            question.prompt.timed,
          );
        }}
      />
      <AnswerInput
        key={`answer-${number}`}
        question={question}
        disabled={answered}
        chosen={answered && lastRecord?.answer.kind === 'choice' ? lastRecord.answer.id : undefined}
        onAnswer={answer}
      />
      {lastResult && (
        <FeedbackPanel
          key={`feedback-${number}`}
          result={lastResult}
          title={plan.drill.title}
          slowTargetMs={lastRecord?.slow ? plan.drill.tiers[lastRecord.tier]?.targetMs : undefined}
          last={records.length >= plan.length}
          playedAt={playing?.source === 'feedback' ? playing.origin : null}
          onPlay={() => {
            play(
              lastResult.feedback.audio,
              lastResult.feedback.context,
              lastResult.feedback.timed,
              'feedback',
            );
          }}
          onNext={next}
        />
      )}
    </div>
  );
}

function AnswerInput({
  question,
  disabled,
  chosen,
  onAnswer,
}: {
  question: Question;
  disabled: boolean;
  chosen?: string;
  onAnswer: (a: Answer) => void;
}) {
  const { input } = question;
  switch (input.kind) {
    case 'choice':
      return (
        <ChoiceAnswer
          options={input.options}
          disabled={disabled}
          chosen={chosen}
          onAnswer={(id) => {
            onAnswer({ kind: 'choice', id });
          }}
        />
      );
    case 'staff':
      return (
        <StaffAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(columns) => {
            onAnswer({ kind: 'staff', columns });
          }}
        />
      );
    case 'notes':
      return (
        <PlayAnswer
          count={input.count}
          disabled={disabled}
          onAnswer={(midis) => {
            onAnswer({ kind: 'notes', midis });
          }}
        />
      );
    case 'steps':
      return (
        <StepsAnswer
          steps={input.steps}
          notesPerStep={input.notesPerStep}
          until={input.until}
          disabled={disabled}
          onAnswer={(steps) => {
            onAnswer({ kind: 'steps', steps });
          }}
        />
      );
    case 'numbers':
      return (
        <NumbersAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(values) => {
            onAnswer({ kind: 'numbers', values });
          }}
        />
      );
    case 'keySignature':
      return (
        <KeySignatureAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(accidentals) => {
            onAnswer({ kind: 'keySignature', accidentals });
          }}
        />
      );
    case 'taps':
      return (
        <TapAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(times) => {
            onAnswer({ kind: 'taps', times });
          }}
        />
      );
    case 'rhythm':
      return (
        <RhythmAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(events) => {
            onAnswer({ kind: 'rhythm', events });
          }}
        />
      );
    case 'melody':
      return (
        <MelodyAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(columns, events) => {
            onAnswer({ kind: 'melody', columns, events });
          }}
        />
      );
    case 'satb':
      return (
        <SatbAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(columns, ncts) => {
            onAnswer({ kind: 'satb', columns, ...(ncts ? { ncts } : {}) });
          }}
        />
      );
    case 'bassNumerals':
      return (
        <BassNumeralsAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(bass, numerals) => {
            onAnswer({ kind: 'bassNumerals', bass, numerals });
          }}
        />
      );
    case 'counterpoint':
      return (
        <CounterpointAnswer
          spec={input}
          disabled={disabled}
          onAnswer={(line) => {
            onAnswer({ kind: 'counterpoint', line });
          }}
        />
      );
  }
}
