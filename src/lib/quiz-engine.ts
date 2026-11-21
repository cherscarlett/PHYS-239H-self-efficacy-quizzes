import type { CoreQuestion, QuestionPart, Quiz } from "@/lib/quiz-types";

export type AnswerAttempt = {
  questionId: string;
  partId: string;
  optionId: string;
  correct: boolean;
};

export type QuizSession = {
  questionIndex: number; // Index into coreQuestionIds
  partIndex: number;
  selectedOptionId: string | null;
  lastIncorrectOptionId: string | null;
  phase: "answering" | "correct" | "complete";
  attempts: AnswerAttempt[];
};

export function startQuiz(_quiz: Quiz): QuizSession {
  return {
    questionIndex: 0,
    partIndex: 0,
    selectedOptionId: null,
    lastIncorrectOptionId: null,
    phase: "answering",
    attempts: [],
  };
}

export function getCurrentCoreQuestion(quiz: Quiz, session: QuizSession): CoreQuestion | undefined {
  if (session.phase === "complete") return undefined;
  const id = quiz.coreQuestionIds[session.questionIndex];
  return quiz.questions.find((question) => question.id === id);
}

export function getCurrentQuestion(quiz: Quiz, session: QuizSession): QuestionPart | undefined {
  return getCurrentCoreQuestion(quiz, session)?.parts[session.partIndex];
}

export function selectAnswer(session: QuizSession, optionId: string): QuizSession {
  if (session.phase !== "answering") return session;
  return {
    ...session,
    selectedOptionId: optionId,
    lastIncorrectOptionId: null,
  };
}

export function submitAnswer(quiz: Quiz, session: QuizSession): QuizSession {
  const question = getCurrentCoreQuestion(quiz, session);
  const part = getCurrentQuestion(quiz, session);
  if (!question || !part || session.phase !== "answering" || !session.selectedOptionId) return session;
  if (!part.options.some((option) => option.id === session.selectedOptionId)) return session;
  const correct = session.selectedOptionId === part.correctOptionId;
  const attempt: AnswerAttempt = {
    questionId: question.id,
    partId: part.id,
    optionId: session.selectedOptionId,
    correct,
  };
  return {
    ...session,
    attempts: [...session.attempts, attempt],
    phase: correct ? "correct" : "answering",
    lastIncorrectOptionId: correct ? null : session.selectedOptionId,
    selectedOptionId: correct ? session.selectedOptionId : null,
  };
}

export function advanceQuiz(quiz: Quiz, session: QuizSession): QuizSession {
  if (session.phase !== "correct") return session;
  const core = getCurrentCoreQuestion(quiz, session);
  if (!core) return session;
  if (session.partIndex + 1 < core.parts.length) {
    return { ...session, partIndex: session.partIndex + 1, selectedOptionId: null,
      lastIncorrectOptionId: null, phase: "answering" };
  }
  const nextIndex = session.questionIndex + 1;
  if (nextIndex >= quiz.coreQuestionIds.length) {
    return { ...session, questionIndex: nextIndex, partIndex: 0,
      selectedOptionId: null, lastIncorrectOptionId: null, phase: "complete" };
  }
  return { ...session, questionIndex: nextIndex, partIndex: 0, selectedOptionId: null,
    lastIncorrectOptionId: null, phase: "answering" };
}

export function totalParts(quiz: Quiz): number {
  return quiz.coreQuestionIds.reduce((count, id) =>
    count + (quiz.questions.find((q) => q.id === id)?.parts.length ?? 0), 0);
}

export function completedParts(quiz: Quiz, session: QuizSession): number {
  if (session.phase === "complete") return totalParts(quiz);
  const earlier = quiz.coreQuestionIds.slice(0, session.questionIndex).reduce((count, id) =>
    count + (quiz.questions.find((q) => q.id === id)?.parts.length ?? 0), 0);
  return earlier + session.partIndex + (session.phase === "correct" ? 1 : 0);
}
