import rawCatalog from "@/data/catalog.json";
import type { Catalog, Quiz, QuizLocation } from "@/lib/quiz-types";

function validateCatalog(input: unknown): Catalog {
  const data = input as Catalog;
  const ids = (items: { id: string }[], where: string) => {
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
  if (!quiz.title || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    throw new Error(`Quiz ${quiz.id} must have a title and at least one question`);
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
    if (question.kind !== "core" || !question.prompt || !Array.isArray(question.parts) || !question.parts.length) {
      throw new Error(`Invalid core question: ${question.id}`);
    }
    if (!quiz.coreQuestionIds.includes(question.id)) {
      throw new Error(`Core question ${question.id} must be in coreQuestionIds`);
    }
    ids(question.parts, `parts of ${question.id}`);
    for (const part of question.parts) {
      if (!part.prompt || !part.explanation) throw new Error(`Missing content in ${question.id}.${part.id}`);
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

export const catalog = validateCatalog(rawCatalog);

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
