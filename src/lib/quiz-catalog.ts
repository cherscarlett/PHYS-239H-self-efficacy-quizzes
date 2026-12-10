import rawCatalog from "@/data/catalog.json";
import { equivalent, parseAnswerExpression } from "@/lib/expression";
import { figureIds } from "@/lib/figures";
import { isRecognizedQuantity } from "@/lib/quantity";
import type {
  Catalog, CoreQuestion, EquationPart, NumericPart, QuantitiesPart, QuestionPart, Quiz, QuizLocation, TextPart,
} from "@/lib/quiz-types";

function validateCatalog(input: unknown): Catalog {
  const data = input as Catalog;
  if (process.env.SKIP_CATALOG_VALIDATION === "true") return data;
  const ids =(items: { id: string }[], where: string) => {
    if (!Array.isArray(items) || items.some((x) => !x || typeof x.id !== "string" || !x.id)) {
      throw new Error(`Invalid IDs in ${where}`);
    }
    if (new Set(items.map((x) => x.id)).size !== items.length) {
      throw new Error(`Duplicate IDs in ${where}`);
    }
  };

  if (!data || data.version !== 2) {
    throw new Error(`Invalid catalog.json: expected "version": 2, received ${JSON.stringify(data?.version)}`);
  }
  if (!Array.isArray(data.departments)) {
    throw new Error('Invalid catalog.json: "departments" must be an array');
  }
  ids(data.departments, "departments");
  for (const department of data.departments) {
    if (typeof department.title !== "string") throw new Error(`Missing department title: ${department.id}`);
    ids(department.courses, `courses of ${department.id}`);
    for (const course of department.courses) {
      if (typeof course.title !== "string") throw new Error(`Missing course title: ${course.id}`);
      ids(course.subjects, `subjects of ${course.id}`);
      for (const subject of course.subjects) {
        if (typeof subject.title !== "string") throw new Error(`Missing subject title: ${subject.id}`);
        ids(subject.quizzes, `quizzes of ${subject.id}`);
        for (const quiz of subject.quizzes) validateQuiz(quiz, ids);
      }
    }
  }
  return data;
}

function validateQuiz(
  quiz: Quiz,
  ids: (items: { id: string }[], where: string) => void,
) {
  if (!quiz.title || !Array.isArray(quiz.questions) ||
      !quiz.questions.some((question) => Array.isArray(question?.parts) && question.parts.length > 0)) {
    throw new Error(`Quiz ${quiz.id} must have a title and at least one question with parts`);
  }
  ids(quiz.questions, `questions of ${quiz.id}`);
  if (!Array.isArray(quiz.coreQuestionIds) || quiz.coreQuestionIds.length === 0 ||
      quiz.coreQuestionIds.some((id) => typeof id !== "string") ||
      new Set(quiz.coreQuestionIds).size !== quiz.coreQuestionIds.length) {
    throw new Error(`Quiz ${quiz.id} must have unique coreQuestionIds`);
  }
  const questionMap = new Map(quiz.questions.map((question) => [question.id, question]));
  for (const id of quiz.coreQuestionIds) {
    if (!questionMap.has(id)) throw new Error(`Missing core question ${id} in ${quiz.id}`);
  }
  for (const question of quiz.questions) {
    if (question.kind !== "core" || !question.prompt || !Array.isArray(question.parts)) {
      throw new Error(`Invalid core question: ${question.id}`);
    }
    if (!quiz.coreQuestionIds.includes(question.id)) {
      throw new Error(`Core question ${question.id} must be in coreQuestionIds`);
    }
    if (question.figure !== undefined && !figureIds.includes(question.figure)) {
      throw new Error(`Unknown figure in ${question.id}`);
    }
    ids(question.parts, `parts of ${question.id}`);
    for (const part of question.parts) {
      if (!part.prompt || !part.concept) throw new Error(`Missing content in ${question.id}.${part.id}`);
      if (part.explanation !== undefined && typeof part.explanation !== "string") {
        throw new Error(`Explanation in ${question.id}.${part.id} must be text`);
      }
      if (part.showIf !== undefined) validateCondition(question, part, `${question.id}.${part.id}`);
      if (part.kind === "numeric") {
        validateNumericPart(part, `${question.id}.${part.id}`);
        continue;
      }
      if (part.kind === "equation") {
        validateEquationPart(part, `${question.id}.${part.id}`);
        continue;
      }
      if (part.kind === "text") {
        validateTextPart(part, `${question.id}.${part.id}`);
        continue;
      }
      if (part.kind === "quantities") {
        validateQuantitiesPart(part, `${question.id}.${part.id}`);
        continue;
      }
      ids(part.options, `options of ${question.id}.${part.id}`);
      if (part.options.length < 2 || part.options.some((option) => !option.text)) {
        throw new Error(`Part ${question.id}.${part.id} needs at least two options with text`);
      }
      if (!part.options.some((option) => option.id === part.correctOptionId)) {
        throw new Error(`Invalid correctOptionId in ${question.id}.${part.id}`);
      }
      for (const option of part.options) {
        if (option.id !== part.correctOptionId &&
            (typeof option.hint !== "string" || !option.hint.trim())) {
          throw new Error(`Missing answer-specific hint: ${question.id}.${part.id}.${option.id}`);
        }
      }
    }
  }
}

function validateNumericPart(part: NumericPart, where: string) {
  if (typeof part.answer !== "number" || !Number.isFinite(part.answer)) {
    throw new Error(`Numeric part ${where} needs a numeric answer`);
  }
  if (part.tolerance !== undefined && (typeof part.tolerance !== "number" || !(part.tolerance >= 0))) {
    throw new Error(`Invalid tolerance in ${where}`);
  }
  if (part.unit !== undefined && typeof part.unit !== "string") {
    throw new Error(`Invalid unit in ${where}`);
  }
  if (typeof part.hint !== "string" || !part.hint.trim()) {
    throw new Error(`Missing hint for other incorrect answers: ${where}`);
  }
  if (part.incorrectAnswers !== undefined && (!Array.isArray(part.incorrectAnswers) ||
      part.incorrectAnswers.some((incorrect) => typeof incorrect?.value !== "number" ||
        !Number.isFinite(incorrect.value) || typeof incorrect.hint !== "string" || !incorrect.hint.trim()))) {
    throw new Error(`Each incorrect answer in ${where} needs a numeric value and a hint`);
  }
}

function readableExpression(text: unknown): boolean {
  const expression = typeof text === "string" ? parseAnswerExpression(text) : null;
  return expression !== null && equivalent(expression, expression);
}

function validateEquationPart(part: EquationPart, where: string) {
  const answers = Array.isArray(part.answer) ? part.answer : [part.answer];
  const values = answers.map((answer) => (typeof answer === "string" ? answer : answer?.value));
  if (answers.length === 0 || !values.every(readableExpression)) {
    throw new Error(`Equation part ${where} needs answer expressions the quiz can read`);
  }
  const answerIds = answers.flatMap((answer) => (typeof answer === "string" ? [] : [answer?.id]));
  if (answerIds.some((id) => typeof id !== "string" || !id) || new Set(answerIds).size !== answerIds.length) {
    throw new Error(`Answer ids in ${where} must be unique, non-empty strings`);
  }
  if (part.symbol !== undefined && typeof part.symbol !== "string") {
    throw new Error(`Invalid symbol in ${where}`);
  }
  if (typeof part.hint !== "string" || !part.hint.trim()) {
    throw new Error(`Missing hint for other incorrect answers: ${where}`);
  }
  if (part.incorrectAnswers !== undefined && (!Array.isArray(part.incorrectAnswers) ||
      part.incorrectAnswers.some((incorrect) => !readableExpression(incorrect?.value) ||
        typeof incorrect.hint !== "string" || !incorrect.hint.trim()))) {
    throw new Error(`Each incorrect answer in ${where} needs an expression the quiz can read and a hint`);
  }
}

function validateTextPart(part: TextPart, where: string) {
  const answers = Array.isArray(part.answer) ? part.answer : [part.answer];
  if (answers.length === 0 || answers.some((answer) => typeof answer !== "string" || !answer.trim())) {
    throw new Error(`Text part ${where} needs at least one accepted answer`);
  }
  if (typeof part.hint !== "string" || !part.hint.trim()) {
    throw new Error(`Missing hint for other incorrect answers: ${where}`);
  }
  if (part.incorrectAnswers !== undefined && (!Array.isArray(part.incorrectAnswers) ||
      part.incorrectAnswers.some((incorrect) => typeof incorrect?.value !== "string" || !incorrect.value.trim() ||
        typeof incorrect.hint !== "string" || !incorrect.hint.trim()))) {
    throw new Error(`Each incorrect answer in ${where} needs a value and a hint`);
  }
}

function validateQuantitiesPart(part: QuantitiesPart, where: string) {
  if (!Array.isArray(part.fields) || part.fields.length === 0) {
    throw new Error(`Quantities part ${where} needs at least one field`);
  }
  part.fields.forEach((field, index) => {
    const at = `${where}.fields[${index}]`;
    if (typeof field?.symbol !== "string" || !field.symbol.trim()) throw new Error(`Missing symbol in ${at}`);
    const answers = Array.isArray(field.answer) ? field.answer : [field.answer];
    if (answers.length === 0 ||
        answers.some((answer) => typeof answer !== "string" || !isRecognizedQuantity(answer))) {
      throw new Error(`Each answer in ${at} must be a number with units the quiz can read`);
    }
    if (field.tolerance !== undefined && (typeof field.tolerance !== "number" || !(field.tolerance >= 0))) {
      throw new Error(`Invalid tolerance in ${at}`);
    }
    if (field.incorrectAnswers !== undefined && (!Array.isArray(field.incorrectAnswers) ||
        field.incorrectAnswers.some((incorrect) => typeof incorrect?.value !== "string" ||
          !isRecognizedQuantity(incorrect.value) || typeof incorrect.hint !== "string" || !incorrect.hint.trim()))) {
      throw new Error(`Each incorrect answer in ${at} needs a number with units the quiz can read and a hint`);
    }
  });
  if (typeof part.hint !== "string" || !part.hint.trim()) {
    throw new Error(`Missing hint for other incorrect answers: ${where}`);
  }
}

function validateCondition(question: CoreQuestion, part: QuestionPart, where: string) {
  const condition = part.showIf;
  const earlier = question.parts.slice(0, question.parts.indexOf(part)).find((p) => p.id === condition?.part);
  const answers = earlier?.kind === "equation"
    ? (Array.isArray(earlier.answer) ? earlier.answer : [earlier.answer])
    : [];
  if (typeof condition?.part !== "string" || typeof condition.answer !== "string" ||
      !answers.some((answer) => typeof answer !== "string" && answer.id === condition.answer)) {
    throw new Error(`showIf in ${where} must name an earlier equation part in this question and one of its answer ids`);
  }
}

function withoutDrafts(data: Catalog): Catalog {
  return {
    ...data,
    departments: data.departments.map((department) => ({
      ...department,
      courses: department.courses.map((course) => ({
        ...course,
        subjects: course.subjects.map((subject) => ({
          ...subject,
          quizzes: subject.quizzes.map((quiz) => {
            const questions = quiz.questions.filter((question) => question.parts.length > 0);
            const ready = new Set(questions.map((question) => question.id));
            return { ...quiz, questions, coreQuestionIds: quiz.coreQuestionIds.filter((id) => ready.has(id)) };
          }),
        })),
      })),
    })),
  };
}

export const catalog = withoutDrafts(validateCatalog(rawCatalog));

export function allQuizLocations(): QuizLocation[] {
  return catalog.departments.flatMap((department) =>
    department.courses.flatMap((course) =>
      course.subjects.flatMap((subject) =>
        subject.quizzes.map((quiz) => ({ department, course, subject, quiz })),
      ),
    ),
  );
}

export function quizPath(location: QuizLocation) {
  const { department, course, subject, quiz } = location;
  return `/${department.id}/${course.id}/${subject.id}/${quiz.id}`;
}

export function findQuizByPath(
  departmentId: string,
  courseId: string,
  subjectId: string,
  quizId: string,
): QuizLocation | undefined {
  return allQuizLocations().find(({ department, course, subject, quiz }) =>
    department.id === departmentId && course.id === courseId &&
    subject.id === subjectId && quiz.id === quizId,
  );
}
