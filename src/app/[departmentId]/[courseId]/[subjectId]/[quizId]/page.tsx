import Link from "next/link";
import { notFound } from "next/navigation";
import { allQuizLocations, findQuizByPath } from "@/lib/quiz-catalog";
import { QuizRunner } from "@/components/quiz-runner";

type RouteParams = {
  departmentId: string;
  courseId: string;
  subjectId: string;
  quizId: string;
};

export function generateStaticParams(): RouteParams[] {
  return allQuizLocations().map(({ department, course, subject, quiz }) => ({
    departmentId: department.id,
    courseId: course.id,
    subjectId: subject.id,
    quizId: quiz.id,
  }));
}

export default async function QuizPage({ params }: { params: Promise<RouteParams> }) {
  const { departmentId, courseId, subjectId, quizId } = await params;
  const location = findQuizByPath(departmentId, courseId, subjectId, quizId);
  if (!location) notFound();

  const sessionId = `${departmentId}/${courseId}/${subjectId}/${quizId}`;

  return (
    <main>
      <nav aria-label="Course hierarchy">
        <Link href="/">Catalog</Link> / {location.department.title} ({location.department.id}) / {location.course.title} ({location.course.id}) / {location.subject.title}
      </nav>
      <h1>{location.quiz.title}</h1>
      <small>Authors: {location.quiz.authors}</small>
      <hr />
      <p>{location.quiz.description}</p>
      <QuizRunner key={sessionId} quiz={location.quiz} sessionId={sessionId} />
    </main>
  );
}
