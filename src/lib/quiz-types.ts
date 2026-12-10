import type { FigureId } from "@/lib/figures";

/** Content hierarchy: department > course > subject > quiz. */
export type AnswerOption = {
  id: string;
  text: string; // Markdown, optionally with LaTeX
  hint?: string; // Answer-specific feedback for incorrect choices
};

export type PartCondition = {
  part: string;
  answer: string;
};

export type ChoicePart = {
  id: string;
  kind?: "choice";
  showIf?: PartCondition;
  prompt: string;
  concept: string;
  options: AnswerOption[];
  correctOptionId: string;
  explanation?: string; // Shown after the learner answers correctly
};

export type IncorrectAnswer = {
  value: number;
  hint: string;
};

export type NumericPart = {
  id: string;
  kind: "numeric";
  showIf?: PartCondition;
  prompt: string;
  concept: string;
  answer: number;
  unit?: string;
  tolerance?: number;
  incorrectAnswers?: IncorrectAnswer[];
  hint: string;
  explanation?: string;
};

export type IncorrectExpression = {
  value: string;
  hint: string;
};

export type EquationAnswer = {
  id: string;
  value: string;
};

export type EquationPart = {
  id: string;
  kind: "equation";
  showIf?: PartCondition;
  prompt: string;
  concept: string;
  symbol?: string;
  answer: string | (string | EquationAnswer)[];
  incorrectAnswers?: IncorrectExpression[];
  hint: string;
  explanation?: string;
};

export type IncorrectText = {
  value: string;
  hint: string;
};

export type TextPart = {
  id: string;
  kind: "text";
  showIf?: PartCondition;
  prompt: string;
  concept: string;
  answer: string | string[];
  incorrectAnswers?: IncorrectText[];
  hint: string;
  explanation?: string;
};

export type IncorrectQuantity = {
  value: string;
  hint: string;
};

export type QuantityField = {
  symbol: string;
  answer: string | string[];
  tolerance?: number;
  incorrectAnswers?: IncorrectQuantity[];
};

export type QuantitiesPart = {
  id: string;
  kind: "quantities";
  showIf?: PartCondition;
  prompt: string;
  concept: string;
  fields: QuantityField[];
  hint: string;
  explanation?: string;
};

export type QuestionPart = ChoicePart | NumericPart | EquationPart | TextPart | QuantitiesPart;

export type CoreQuestion = {
  id: string;
  kind: "core";
  prompt: string; // Shared context for the parts
  figure?: FigureId;
  parts: QuestionPart[];
};

export type Quiz = {
  id: string;
  title: string;
  description: string;
  authors: string;
  coreQuestionIds: string[]; // IDs of core questions, in display order
  questions: CoreQuestion[];
};

export type Subject = { id: string; title: string; quizzes: Quiz[] };
export type Course = { id: string; title: string; subjects: Subject[] };
export type Department = { id: string; title: string; courses: Course[] };
export type Catalog = { version: 2; departments: Department[] };

export type QuizLocation = {
  department: Department;
  course: Course;
  subject: Subject;
  quiz: Quiz;
};
