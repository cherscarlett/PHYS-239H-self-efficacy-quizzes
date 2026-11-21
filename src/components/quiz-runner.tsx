"use client";

import { useEffect, useState } from "react";
import { MathRenderer } from "@/components/math-renderer";
import {
  advanceQuiz, completedParts, getCurrentCoreQuestion, getCurrentQuestion,
  selectAnswer, startQuiz, submitAnswer, totalParts, type QuizSession,
} from "@/lib/quiz-engine";
import type { Quiz } from "@/lib/quiz-types";
import { restoreQuizProgress, saveQuizProgress } from "@/lib/quiz-session-storage";

export function QuizRunner({ quiz, sessionId }: { quiz: Quiz; sessionId: string }) {
  const [session, setSession] = useState<QuizSession>(() => startQuiz(quiz));
  const [restored, setRestored] = useState(false);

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
  const coreQuestion = getCurrentCoreQuestion(quiz, session);
  const part = getCurrentQuestion(quiz, session);
  const count = totalParts(quiz);
  const done = completedParts(quiz, session);
  const wrongAttempts = session.attempts.filter((attempt) => !attempt.correct);
  const firstTryCorrect = quiz.coreQuestionIds.flatMap((id) => {
    const question = quiz.questions.find((q) => q.id === id);
    return question?.parts.map((p) => ({ questionId: id, partId: p.id })) ?? [];
  }).filter(({ questionId, partId }) => {
    const first = session.attempts.find((a) => a.questionId === questionId && a.partId === partId);
    return first?.correct === true;
  }).length;
  const incorrectOption = part?.options.find((o) => o.id === session.lastIncorrectOptionId);

  if (!restored) return <p>Loading quiz progress...</p>;

  if (session.phase === "complete") {
    return (
      <section aria-live="polite">
        <h2>Practice summary</h2>
        <p>Completed: {count} / {count} parts</p>
        <p>Correct on first attempt: {firstTryCorrect} / {count}</p>
        <p>Incorrect attempts (hints provided): {wrongAttempts.length}</p>
        <button type="button" onClick={() => setSession(startQuiz(quiz))}>Try again</button>
      </section>
    );
  }

  if (!coreQuestion || !part) return <p>Could not find the next question part.</p>;

  const hasNext = done < count;
  return (
    <section aria-labelledby="question-title">
      <p>Core question {session.questionIndex + 1} of {quiz.coreQuestionIds.length}, part {session.partIndex + 1} of {coreQuestion.parts.length}</p>
      <label htmlFor="quiz-progress">Parts completed</label>{" "}
      <progress id="quiz-progress" value={done} max={count}>{done} of {count}</progress>
      <h2 id="question-title">Question</h2>
      <MathRenderer content={coreQuestion.prompt} />
      <MathRenderer content={part.prompt} />
      <fieldset disabled={session.phase === "correct"}>
        <legend>Choose one answer</legend>
        {part.options.map((option) => (
          <div key={option.id}>
            <label>
              <input
                type="radio"
                name={`question-${coreQuestion.id}-${part.id}`}
                value={option.id}
                checked={session.selectedOptionId === option.id}
                onChange={() => setSession((prev) => selectAnswer(prev, option.id))}
              />
              <MathRenderer content={option.text} />
            </label>
          </div>
        ))}
      </fieldset>
      {session.phase === "answering" && (
        <button
          type="button"
          disabled={!session.selectedOptionId}
          onClick={() => setSession((prev) => submitAnswer(quiz, prev))}
        >
          Check answer
        </button>
      )}
      {session.phase === "answering" && incorrectOption?.hint && (
        <aside role="status" aria-live="polite">
          <h3>Hint for this answer</h3>
          <MathRenderer content={incorrectOption.hint} />
          <p>Try the same part again.</p>
        </aside>
      )}
      {session.phase === "correct" && (
        <section role="status" aria-live="polite">
          <h3>Correct</h3>
          <MathRenderer content={part.explanation} />
          <button type="button" onClick={() => setSession((prev) => advanceQuiz(quiz, prev))}>
            {hasNext ? "Next part" : "See summary"}
          </button>
        </section>
      )}
      <p>Correct on first attempt: {firstTryCorrect} / {count}</p>
      <p>Hints provided: {wrongAttempts.length}</p>
      <button type="button" onClick={() => setSession(startQuiz(quiz))}>Restart quiz</button>
    </section>
  );
}
