/** Content hierarchy: department > course > subject > quiz. */
export type AnswerOption = {
  id: string;
  text: string; // Markdown, optionally with LaTeX
  hint?: string; // Answer-specific feedback for incorrect choices
};

export type QuestionPart = {
  id: string;
  prompt: string;
  options: AnswerOption[];
  correctOptionId: string;
  explanation: string; // Shown after the learner answers correctly
};

export type CoreQuestion = {
  id: string;
  kind: "core";
  prompt: string; // Shared context for the parts
  parts: QuestionPart[];
};

export type Quiz = {
  id: string;
  title: string;
  description: string;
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
