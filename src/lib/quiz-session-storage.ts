import type { Quiz } from "@/lib/quiz-types";
import {
  canSubmit, isCorrectEntry, isPartActive, isTypedPart, type AnswerAttempt, type QuizSession,
} from "@/lib/quiz-engine";

const STORAGE_VERSION = 1;
const STORAGE_PREFIX = "latex-quiz:session:v1:";

export function quizSessionStorageKey(sessionId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(sessionId)}`;
}

type StoredQuizSession = {
  version: number;
  quizSnapshot: string;
  session: QuizSession;
  updatedAt?: number; // Optional for compatibility with previously saved tab sessions.
};

type RestoredSession = { session: QuizSession; updatedAt: number };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reject malformed progress and progress from a different version of the quiz. */
export function isValidQuizSession(quiz: Quiz, value: unknown): value is QuizSession {
  if (!isObject(value)) return false;
  const { questionIndex, partIndex, phase, selectedOptionId, enteredValue, lastIncorrectOptionId,
    lastIncorrectEntry, attempts } = value;

  if (!Number.isInteger(questionIndex) || !Number.isInteger(partIndex) ||
      (questionIndex as number) < 0 || (partIndex as number) < 0 ||
      !["answering", "correct", "complete"].includes(String(phase)) ||
      typeof enteredValue !== "string" ||
      (lastIncorrectEntry !== null && typeof lastIncorrectEntry !== "string") ||
      !Array.isArray(attempts)) return false;

  if (phase === "complete") {
    if (questionIndex !== quiz.coreQuestionIds.length || partIndex !== 0 ||
        selectedOptionId !== null || lastIncorrectOptionId !== null ||
        enteredValue !== "" || lastIncorrectEntry !== null) return false;
  } else {
    if ((questionIndex as number) >= quiz.coreQuestionIds.length) return false;
    const core = quiz.questions.find((q) => q.id === quiz.coreQuestionIds[questionIndex as number]);
    const part = core?.parts[partIndex as number];
    if (!part) return false;
    if (isTypedPart(part)) {
      if (selectedOptionId !== null || lastIncorrectOptionId !== null) return false;
      if (typeof lastIncorrectEntry === "string" &&
          (!canSubmit(part, lastIncorrectEntry) || isCorrectEntry(part, lastIncorrectEntry))) return false;
      if (phase === "correct" && (lastIncorrectEntry !== null || !isCorrectEntry(part, enteredValue))) return false;
    } else {
      if (enteredValue !== "" || lastIncorrectEntry !== null) return false;
      if (selectedOptionId !== null && !part.options.some((o) => o.id === selectedOptionId)) return false;
      if (lastIncorrectOptionId !== null &&
          !part.options.some((o) => o.id === lastIncorrectOptionId && o.id !== part.correctOptionId)) return false;
      if (phase === "correct" && selectedOptionId !== part.correctOptionId) return false;
      if (phase === "answering" && selectedOptionId === part.correctOptionId) return false;
    }
  }

  const attemptsValid = attempts.every((attempt: unknown) => {
    if (!isObject(attempt) || typeof attempt.questionId !== "string" ||
        typeof attempt.partId !== "string" || typeof attempt.correct !== "boolean") return false;
    const core = quiz.questions.find((q) => q.id === attempt.questionId);
    const part = core?.parts.find((p) => p.id === attempt.partId);
    if (part && isTypedPart(part)) {
      return typeof attempt.entry === "string" && canSubmit(part, attempt.entry) &&
        attempt.correct === isCorrectEntry(part, attempt.entry);
    }
    return typeof attempt.optionId === "string" && Boolean(part?.options.some((o) => o.id === attempt.optionId)) &&
      attempt.correct === (attempt.optionId === part?.correctOptionId);
  });
  if (!attemptsValid) return false;
  if (phase === "complete") return true;
  const core = quiz.questions.find((q) => q.id === quiz.coreQuestionIds[questionIndex as number]);
  const part = core?.parts[partIndex as number];
  return Boolean(core && part && isPartActive(core, part, attempts as AnswerAttempt[]));
}

function readRecord(
  storage: Pick<Storage, "getItem">,
  sessionId: string,
  quiz: Quiz,
): RestoredSession | null {
  try {
    const raw = storage.getItem(quizSessionStorageKey(sessionId));
    if (!raw) return null;
    const record: unknown = JSON.parse(raw);
    if (!isObject(record) || record.version !== STORAGE_VERSION ||
        record.quizSnapshot !== JSON.stringify(quiz) ||
        !isValidQuizSession(quiz, record.session)) return null;
    const updatedAt = record.updatedAt;
    return { session: record.session, updatedAt: typeof updatedAt === "number" &&
      Number.isFinite(updatedAt) && updatedAt >= 0 ? updatedAt : 0 };
  } catch {
    return null; // Browser storage can be restricted or contain invalid JSON.
  }
}

/** Read either storage independently; keep the original helper for compatibility. */
export function readQuizSession(
  storage: Pick<Storage, "getItem">,
  sessionId: string,
  quiz: Quiz,
): QuizSession | null {
  return readRecord(storage, sessionId, quiz)?.session ?? null;
}

/**
 * Choose the most recently updated valid snapshot. A tab's sessionStorage is
 * preferred for ties, but localStorage restores progress after closing a tab.
 */
export function restoreQuizProgress(
  tabStorage: Pick<Storage, "getItem">,
  persistentStorage: Pick<Storage, "getItem">,
  sessionId: string,
  quiz: Quiz,
): QuizSession | null {
  const tab = readRecord(tabStorage, sessionId, quiz);
  const persistent = readRecord(persistentStorage, sessionId, quiz);
  if (!tab) return persistent?.session ?? null;
  if (!persistent) return tab.session;
  return persistent.updatedAt > tab.updatedAt ? persistent.session : tab.session;
}

function serialize(quiz: Quiz, session: QuizSession): string {
  const record: StoredQuizSession = {
    version: STORAGE_VERSION,
    quizSnapshot: JSON.stringify(quiz),
    session,
    updatedAt: Date.now(),
  };
  return JSON.stringify(record);
}

export function writeQuizSession(
  storage: Pick<Storage, "setItem">,
  sessionId: string,
  quiz: Quiz,
  session: QuizSession,
): void {
  try {
    storage.setItem(quizSessionStorageKey(sessionId), serialize(quiz, session));
  } catch {
    // Allow answering even when storage is blocked or full.
  }
}

/** A single serialized record is written to both stores at every change. */
export function saveQuizProgress(
  tabStorage: Pick<Storage, "setItem">,
  persistentStorage: Pick<Storage, "setItem">,
  sessionId: string,
  quiz: Quiz,
  session: QuizSession,
): void {
  const key = quizSessionStorageKey(sessionId);
  const value = serialize(quiz, session);
  try { tabStorage.setItem(key, value); } catch { /* storage unavailable */ }
  try { persistentStorage.setItem(key, value); } catch { /* storage unavailable */ }
}
