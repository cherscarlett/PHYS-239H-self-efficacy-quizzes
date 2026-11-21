import Link from "next/link";
import { allQuizLocations, quizPath } from "@/lib/quiz-catalog";

export default function HomePage() {
  const locations = allQuizLocations();

  return (
    <main>
      <h1>Course catalog</h1>
      <p>Choose a quiz. Content is loaded from <code>src/data/catalog.json</code>.</p>
      {locations.map((location) => (
        <section key={quizPath(location)}>
          <p>
            {location.department.title} / {location.course.title} / {location.subject.title} / <Link href={quizPath(location)}>{location.quiz.title}</Link>
          </p>
        </section>
      ))}
    </main>
  );
}
