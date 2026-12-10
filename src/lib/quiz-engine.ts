import {
  equivalent, expressionSymbols, parseAnswerExpression, parseLatexExpression, type Expression,
} from "@/lib/expression";
import { acceptsQuantity, parseQuantity, sameQuantity } from "@/lib/quantity";
import type {
  CoreQuestion, EquationPart, NumericPart, QuantitiesPart, QuantityField, QuestionPart, Quiz, TextPart,
} from "@/lib/quiz-types";

export type AnswerAttempt = {
  questionId: string;
  partId: string;
  optionId?: string;
  entry?: string;
  correct: boolean;
};

export type QuizSession = {
  questionIndex: number; // Index into coreQuestionIds
  partIndex: number;
  selectedOptionId: string | null;
  enteredValue: string;
  lastIncorrectOptionId: string | null;
  lastIncorrectEntry: string | null;
  phase: "answering" | "correct" | "complete";
  attempts: AnswerAttempt[];
};

export type TypedPart = NumericPart | EquationPart | TextPart | QuantitiesPart;

const DEFAULT_TOLERANCE = 0.02;
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

export function startQuiz(_quiz: Quiz): QuizSession {
  return {
    questionIndex: 0,
    partIndex: 0,
    selectedOptionId: null,
    enteredValue: "",
    lastIncorrectOptionId: null,
    lastIncorrectEntry: null,
    phase: "answering",
    attempts: [],
  };
}

export function isTypedPart(part: QuestionPart): part is TypedPart {
  return part.kind === "numeric" || part.kind === "equation" || part.kind === "text" || part.kind === "quantities";
}

export function quantityEntries(text: string, count: number): string[] {
  let values: unknown;
  try {
    values = JSON.parse(text);
  } catch {
    values = [];
  }
  return Array.from({ length: count }, (_, index) =>
    Array.isArray(values) && typeof values[index] === "string" ? values[index] : "");
}

export function encodeQuantityEntries(values: string[]): string {
  return JSON.stringify(values);
}

function quantityMatches(text: string, target: string, tolerance: number): boolean {
  return sameQuantity(parseQuantity(text), parseQuantity(target), tolerance);
}

function quantityAnswers(field: QuantityField): string[] {
  return Array.isArray(field.answer) ? field.answer : [field.answer];
}

export function incorrectQuantityFields(part: QuantitiesPart, text: string): boolean[] {
  return quantityEntries(text, part.fields.length).map((entry, index) => {
    const field = part.fields[index];
    return !quantityAnswers(field).some((answer) =>
      acceptsQuantity(parseQuantity(entry), parseQuantity(answer), field.tolerance ?? 0));
  });
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[-_]/g, " ").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim()
    .replace(/^(the|an|a) /, "");
}

function textAnswers(part: TextPart): string[] {
  return (Array.isArray(part.answer) ? part.answer : [part.answer]).map(normalizeText);
}

function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  const value = Number(trimmed);
  return NUMBER_PATTERN.test(trimmed) && Number.isFinite(value) ? value : null;
}

function matchesValue(value: number, target: number, tolerance: number): boolean {
  return Math.abs(value - target) <= tolerance * Math.abs(target);
}

function equationAnswers(part: EquationPart): { id?: string; value: string }[] {
  const answers = Array.isArray(part.answer) ? part.answer : [part.answer];
  return answers.map((answer) => (typeof answer === "string" ? { value: answer } : answer));
}

function equationVocabulary(part: EquationPart): string[] {
  return [
    ...equationAnswers(part).map((answer) => answer.value),
    ...(part.incorrectAnswers ?? []).map((incorrect) => incorrect.value),
  ].flatMap((text) => {
    const expression = parseAnswerExpression(text);
    return expression ? expressionSymbols(expression) : [];
  });
}

function parseEquation(part: EquationPart, text: string): Expression | null {
  const sides = text.split("=");
  return sides.length > 2 ? null : parseLatexExpression(sides[sides.length - 1], equationVocabulary(part));
}

function matchesExpression(text: string, entry: Expression): boolean {
  const expression = parseAnswerExpression(text);
  return expression !== null && equivalent(expression, entry);
}

export function canSubmit(part: TypedPart, text: string): boolean {
  if (part.kind === "quantities") {
    return quantityEntries(text, part.fields.length).every((entry) => parseQuantity(entry) !== null);
  }
  if (part.kind === "text") return normalizeText(text) !== "";
  return part.kind === "numeric" ? parseNumber(text) !== null : parseEquation(part, text) !== null;
}

export function isCorrectEntry(part: TypedPart, text: string): boolean {
  if (part.kind === "quantities") {
    return canSubmit(part, text) && incorrectQuantityFields(part, text).every((incorrect) => !incorrect);
  }
  if (part.kind === "text") {
    const entry = normalizeText(text);
    return entry !== "" && textAnswers(part).includes(entry);
  }
  if (part.kind === "numeric") {
    const value = parseNumber(text);
    return value !== null && matchesValue(value, part.answer, part.tolerance ?? DEFAULT_TOLERANCE);
  }
  const entry = parseEquation(part, text);
  return entry !== null && equationAnswers(part).some((answer) => matchesExpression(answer.value, entry));
}

export function matchedAnswerId(part: QuestionPart, text: string): string | undefined {
  if (part.kind !== "equation") return undefined;
  const entry = parseEquation(part, text);
  return entry ? equationAnswers(part).find((answer) => matchesExpression(answer.value, entry))?.id : undefined;
}

export function isPartActive(question: CoreQuestion, part: QuestionPart, attempts: AnswerAttempt[]): boolean {
  const condition = part.showIf;
  if (!condition) return true;
  const shown = question.parts.find((p) => p.id === condition.part);
  const accepted = attempts.find((attempt) => attempt.correct &&
    attempt.questionId === question.id && attempt.partId === condition.part);
  return Boolean(shown && accepted?.entry !== undefined &&
    matchedAnswerId(shown, accepted.entry) === condition.answer);
}

export function hintForEntry(part: TypedPart, text: string): string {
  if (part.kind === "quantities") {
    const entries = quantityEntries(text, part.fields.length);
    const matches = part.fields.flatMap((field, index) => (field.incorrectAnswers ?? [])
      .filter((incorrect) => quantityMatches(entries[index], incorrect.value, field.tolerance ?? 0)));
    return matches[0]?.hint || part.hint;
  }
  if (part.kind === "text") {
    const entry = normalizeText(text);
    return part.incorrectAnswers?.find((incorrect) => normalizeText(incorrect.value) === entry)?.hint || part.hint;
  }
  if (part.kind === "numeric") {
    const value = parseNumber(text);
    const tolerance = part.tolerance ?? DEFAULT_TOLERANCE;
    return (value !== null &&
      part.incorrectAnswers?.find((incorrect) => matchesValue(value, incorrect.value, tolerance))?.hint) || part.hint;
  }
  const entry = parseEquation(part, text);
  return (entry && part.incorrectAnswers?.find((incorrect) => matchesExpression(incorrect.value, entry))?.hint) ||
    part.hint;
}

export function getCurrentCoreQuestion(quiz: Quiz, session: QuizSession): CoreQuestion | undefined {
  if (session.phase === "complete") return undefined;
  const id = quiz.coreQuestionIds[session.questionIndex];
  return quiz.questions.find((question) => question.id === id);
}

export function getCurrentQuestion(quiz: Quiz, session: QuizSession): QuestionPart | undefined {
  return getCurrentCoreQuestion(quiz, session)?.parts[session.partIndex];
}

export type PartLocation = {
  question: CoreQuestion;
  part: QuestionPart;
  questionIndex: number;
  partIndex: number;
};

export function partLocations(quiz: Quiz): PartLocation[] {
  return quiz.coreQuestionIds.flatMap((id, questionIndex) => {
    const question = quiz.questions.find((q) => q.id === id);
    if (!question) return [];
    return question.parts.map((part, partIndex) => ({ question, part, questionIndex, partIndex }));
  });
}

export function activePartLocations(quiz: Quiz, session: QuizSession): PartLocation[] {
  return partLocations(quiz).filter(({ question, part }) => isPartActive(question, part, session.attempts));
}

export function isBeforeCurrentPart(session: QuizSession, location: PartLocation): boolean {
  return session.phase === "complete" || location.questionIndex < session.questionIndex ||
    (location.questionIndex === session.questionIndex && location.partIndex < session.partIndex);
}

export function acceptedAttempt(session: QuizSession, location: PartLocation): AnswerAttempt | undefined {
  return session.attempts.find((attempt) => attempt.correct &&
    attempt.questionId === location.question.id && attempt.partId === location.part.id);
}

function openPartLocations(quiz: Quiz, session: QuizSession): PartLocation[] {
  return activePartLocations(quiz, session).filter((location) => !acceptedAttempt(session, location));
}

const clearedEntry = {
  selectedOptionId: null, enteredValue: "", lastIncorrectOptionId: null, lastIncorrectEntry: null,
};

export function selectAnswer(session: QuizSession, optionId: string): QuizSession {
  if (session.phase !== "answering") return session;
  return {
    ...session,
    selectedOptionId: optionId,
    lastIncorrectOptionId: null,
  };
}

export function enterValue(session: QuizSession, text: string): QuizSession {
  if (session.phase !== "answering") return session;
  return { ...session, enteredValue: text, lastIncorrectEntry: null };
}

export function submitAnswer(quiz: Quiz, session: QuizSession): QuizSession {
  const question = getCurrentCoreQuestion(quiz, session);
  const part = getCurrentQuestion(quiz, session);
  if (!question || !part || session.phase !== "answering") return session;
  if (isTypedPart(part)) {
    if (!canSubmit(part, session.enteredValue)) return session;
    const correct = isCorrectEntry(part, session.enteredValue);
    return {
      ...session,
      attempts: [...session.attempts,
        { questionId: question.id, partId: part.id, entry: session.enteredValue, correct }],
      phase: correct ? "correct" : "answering",
      lastIncorrectEntry: correct ? null : session.enteredValue,
    };
  }
  if (!session.selectedOptionId) return session;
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
  if (session.phase !== "correct" || !getCurrentCoreQuestion(quiz, session)) return session;
  const open = openPartLocations(quiz, session);
  const next = open.find((location) => !isBeforeCurrentPart(session, location)) ?? open[0];
  if (!next) {
    return { ...session, ...clearedEntry, questionIndex: quiz.coreQuestionIds.length, partIndex: 0, phase: "complete" };
  }
  return { ...session, ...clearedEntry, questionIndex: next.questionIndex, partIndex: next.partIndex, phase: "answering" };
}

export function goToQuestion(quiz: Quiz, session: QuizSession, questionIndex: number): QuizSession {
  if (questionIndex === session.questionIndex) return session;
  const inQuestion = activePartLocations(quiz, session).filter((location) => location.questionIndex === questionIndex);
  const open = inQuestion.find((location) => !acceptedAttempt(session, location));
  if (open) return { ...session, ...clearedEntry, questionIndex, partIndex: open.partIndex, phase: "answering" };
  const last = inQuestion.at(-1);
  if (!last) return session;
  const attempt = acceptedAttempt(session, last);
  return {
    ...session, ...clearedEntry, questionIndex, partIndex: last.partIndex, phase: "correct",
    selectedOptionId: attempt?.optionId ?? null, enteredValue: attempt?.entry ?? "",
  };
}

export function totalParts(quiz: Quiz, session: QuizSession): number {
  return activePartLocations(quiz, session).length;
}

export function completedParts(quiz: Quiz, session: QuizSession): number {
  return activePartLocations(quiz, session).filter((location) => acceptedAttempt(session, location)).length;
}

export function conceptsToStudy(quiz: Quiz, session: QuizSession): string[] {
  const wrongAnswers = new Map<string, number>();
  for (const { question, part } of activePartLocations(quiz, session)) {
    const count = session.attempts.filter((attempt) => !attempt.correct &&
      attempt.questionId === question.id && attempt.partId === part.id).length;
    if (count > 0 && part.concept) wrongAnswers.set(part.concept, (wrongAnswers.get(part.concept) ?? 0) + count);
  }
  return [...wrongAnswers].sort(([, a], [, b]) => b - a).map(([concept]) => concept);
}
