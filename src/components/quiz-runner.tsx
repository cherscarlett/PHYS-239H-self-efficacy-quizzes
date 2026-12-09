"use client";

import { useEffect, useState } from "react";
import { EquationInput, loadEquationEditor } from "@/components/equation-input";
import { MathRenderer } from "@/components/math-renderer";
import { QuestionFigure } from "@/components/question-figure";
import {
  acceptedAttempt, activePartLocations, advanceQuiz, canSubmit, completedParts, conceptsToStudy, currentPartIndex,
  encodeQuantityEntries, enterValue, getCurrentCoreQuestion, getCurrentQuestion, hintForEntry,
  incorrectQuantityFields, isTypedPart, quantityEntries, selectAnswer, startQuiz, submitAnswer, type QuizSession,
} from "@/lib/quiz-engine";
import type { QuestionPart, Quiz } from "@/lib/quiz-types";
import { restoreQuizProgress, saveQuizProgress } from "@/lib/quiz-session-storage";
import styles from "./quiz-runner.module.css";

function AnswerArea({
  part, name, selectedOptionId, enteredValue, incorrectEntry, locked, onSelect, onEnter, onSubmit,
}: {
  part: QuestionPart;
  name: string;
  selectedOptionId: string | null;
  enteredValue: string;
  incorrectEntry?: string | null;
  locked: boolean;
  onSelect: (optionId: string) => void;
  onEnter: (text: string) => void;
  onSubmit?: () => void;
}) {
  if (isTypedPart(part)) {
    const submitButton = onSubmit && (
      <button type="submit" disabled={!canSubmit(part, enteredValue)}>Submit</button>
    );
    const values = part.kind === "quantities" ? quantityEntries(enteredValue, part.fields.length) : [];
    const submitted = part.kind === "quantities" && incorrectEntry
      ? quantityEntries(incorrectEntry, part.fields.length)
      : [];
    const invalidFields = part.kind === "quantities" && incorrectEntry
      ? incorrectQuantityFields(part, incorrectEntry).map((invalid, index) => invalid && values[index] === submitted[index])
      : [];
    return (
      <form onSubmit={(event) => { event.preventDefault(); onSubmit?.(); }}>
        <fieldset disabled={locked}>
          <legend>Enter your answer</legend>
          {part.kind === "quantities" ? (
            <div className={styles.quantities}>
              {part.fields.map((field, index) => (
                <label key={index} className={styles.quantity}>
                  <MathRenderer content={`$${field.symbol} =$`} />
                  <input
                    type="text"
                    value={values[index]}
                    aria-invalid={invalidFields[index] || undefined}
                    onChange={(event) => onEnter(encodeQuantityEntries(
                      values.map((value, position) => (position === index ? event.target.value : value)),
                    ))}
                  />
                </label>
              ))}
              {submitButton}
            </div>
          ) : part.kind === "equation" ? (
            <>
              {part.symbol && <MathRenderer content={`$${part.symbol} =$`} />}
              <div className={styles.entry}>
                <div className={styles.entryField}>
                  <EquationInput key={name} value={enteredValue} disabled={locked} onChange={onEnter} />
                </div>
                {submitButton}
              </div>
            </>
          ) : (
            <div className={styles.entry}>
              <label className={styles.entry}>
                <input type="text" value={enteredValue} onChange={(event) => onEnter(event.target.value)} />
                {part.kind === "numeric" && part.unit && <MathRenderer content={part.unit} />}
              </label>
              {submitButton}
            </div>
          )}
        </fieldset>
      </form>
    );
  }
  return (
    <fieldset disabled={locked}>
      <legend>Choose one answer</legend>
      {part.options.map((option) => (
        <div key={option.id}>
          <label className={styles.option}>
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={selectedOptionId === option.id}
              onChange={() => onSelect(option.id)}
            />
            <MathRenderer content={option.text} />
          </label>
        </div>
      ))}
    </fieldset>
  );
}

export function QuizRunner({ quiz, sessionId }: { quiz: Quiz; sessionId: string }) {
  const [session, setSession] = useState<QuizSession>(() => startQuiz(quiz));
  const [restored, setRestored] = useState(false);
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);

  // Client-side only: read after hydration so the server and browser first render agree.
  useEffect(() => {
    const saved = restoreQuizProgress(window.sessionStorage, window.localStorage, sessionId, quiz);
    setSession(saved ?? startQuiz(quiz));
    setRestored(true);
  }, [quiz, sessionId]);

  // Never write the initial empty state before the saved session is restored.
  useEffect(() => {
    if (restored) saveQuizProgress(window.sessionStorage, window.localStorage, sessionId, quiz, session);
  }, [quiz, sessionId, restored, session]);

  useEffect(() => {
    if (quiz.questions.some((question) => question.parts.some((p) => p.kind === "equation"))) {
      void loadEquationEditor();
    }
  }, [quiz]);
  const coreQuestion = getCurrentCoreQuestion(quiz, session);
  const part = getCurrentQuestion(quiz, session);
  const locations = activePartLocations(quiz, session);
  const count = locations.length;
  const done = completedParts(quiz, session);
  const hint = part && isTypedPart(part)
    ? (session.lastIncorrectEntry === null ? undefined : hintForEntry(part, session.lastIncorrectEntry))
    : part?.options.find((o) => o.id === session.lastIncorrectOptionId)?.hint;
  const lastAttempt = session.attempts.findLast((attempt) =>
    attempt.questionId === coreQuestion?.id && attempt.partId === part?.id);
  const currentIndex = currentPartIndex(quiz, session);
  const reviewed = reviewIndex === null ? undefined : locations[reviewIndex];
  const partNumber = (questionIndex: number, partIndex: number) => {
    const inQuestion = locations.filter((location) => location.questionIndex === questionIndex);
    return `part ${inQuestion.findIndex((location) => location.partIndex === partIndex) + 1} of ${inQuestion.length}`;
  };

  if (!restored) return <p>Loading quiz progress...</p>;

  if (reviewed && reviewIndex !== null) {
    const attempt = acceptedAttempt(session, reviewed);
    const nextIndex = reviewIndex + 1;
    return (
      <section aria-labelledby="question-title">
        <p>Reviewing core question {reviewed.questionIndex + 1} of {quiz.coreQuestionIds.length}, {partNumber(reviewed.questionIndex, reviewed.partIndex)}</p>
        <h2 id="question-title">Question</h2>
        <MathRenderer content={reviewed.question.prompt} />
        {reviewed.question.figure && <QuestionFigure id={reviewed.question.figure} />}
        <MathRenderer content={reviewed.part.prompt} />
        <AnswerArea
          part={reviewed.part}
          name={`review-${reviewed.question.id}-${reviewed.part.id}`}
          selectedOptionId={attempt?.optionId ?? null}
          enteredValue={attempt?.entry ?? ""}
          locked
          onSelect={() => undefined}
          onEnter={() => undefined}
        />
        <section>
          <h3>Correct</h3>
          {reviewed.part.explanation && <MathRenderer content={reviewed.part.explanation} />}
        </section>
        <button type="button" disabled={reviewIndex === 0} onClick={() => setReviewIndex(reviewIndex - 1)}>
          Previous part
        </button>{" "}
        <button type="button" onClick={() => setReviewIndex(nextIndex < currentIndex ? nextIndex : null)}>
          {nextIndex < currentIndex ? "Next part" : session.phase === "complete" ? "Back to summary" : "Back to current part"}
        </button>
      </section>
    );
  }

  if (session.phase === "complete") {
    const concepts = conceptsToStudy(quiz, session);
    return (
      <section aria-live="polite">
        <h2>Practice summary</h2>
        <p>Completed: {count} / {count} parts</p>
        {concepts.length > 0 && (
          <>
            <h3>Concepts to study</h3>
            <ol className={styles.concepts}>
              {concepts.map((concept) => <li key={concept}><MathRenderer content={concept} /></li>)}
            </ol>
          </>
        )}
        {count > 0 && <button type="button" onClick={() => setReviewIndex(0)}>Review answers</button>}{" "}
        <button type="button" onClick={() => setSession(startQuiz(quiz))}>Try again</button>
      </section>
    );
  }

  if (!coreQuestion || !part) return <p>Could not find the next question part.</p>;

  const hasNext = done < count;
  return (
    <section aria-labelledby="question-title">
      <p>Core question {session.questionIndex + 1} of {quiz.coreQuestionIds.length}, {partNumber(session.questionIndex, session.partIndex)}</p>
      <label htmlFor="quiz-progress">Parts completed</label>{" "}
      <progress id="quiz-progress" value={done} max={count}>{done} of {count}</progress>
      <h2 id="question-title">Question</h2>
      <MathRenderer content={coreQuestion.prompt} />
      {coreQuestion.figure && <QuestionFigure id={coreQuestion.figure} />}
      <MathRenderer content={part.prompt} />
      <AnswerArea
        part={part}
        name={`question-${coreQuestion.id}-${part.id}`}
        selectedOptionId={session.selectedOptionId}
        enteredValue={session.enteredValue}
        incorrectEntry={session.phase === "answering" ? lastAttempt?.entry : null}
        locked={session.phase === "correct"}
        onSelect={(optionId) => setSession((prev) => selectAnswer(prev, optionId))}
        onEnter={(text) => setSession((prev) => enterValue(prev, text))}
        onSubmit={session.phase === "answering" ? () => setSession((prev) => submitAnswer(quiz, prev)) : undefined}
      />
      {session.phase === "answering" && !isTypedPart(part) && (
        <button
          type="button"
          disabled={!session.selectedOptionId}
          onClick={() => setSession((prev) => submitAnswer(quiz, prev))}
        >
          Check answer
        </button>
      )}
      {session.phase === "answering" && hint && (
        <aside role="status" aria-live="polite">
          <h3>Hint for this answer</h3>
          <MathRenderer content={hint} />
          <p>Try the same part again.</p>
        </aside>
      )}
      {session.phase === "correct" && (
        <section role="status" aria-live="polite">
          <h3>Correct</h3>
          {part.explanation && <MathRenderer content={part.explanation} />}
          <button type="button" onClick={() => setSession((prev) => advanceQuiz(quiz, prev))}>
            {hasNext ? "Next part" : "See summary"}
          </button>
        </section>
      )}
      {currentIndex > 0 && (
        <button type="button" onClick={() => setReviewIndex(currentIndex - 1)}>Previous part</button>
      )}
      <button type="button" onClick={() => setSession(startQuiz(quiz))}>Restart quiz</button>
    </section>
  );
}
