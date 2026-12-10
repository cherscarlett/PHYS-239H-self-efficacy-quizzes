import Link from "next/link";
import { catalog, quizPath } from "@/lib/quiz-catalog";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <main>
      <h1>Course catalog</h1>
      <p>These adaptive-feedback quizzes are created by Wellesley College students to help their peers build conceptual scaffolding and self-efficacy.</p>
      <p>Choose a quiz. Content is loaded from <code>src/data/catalog.json</code>.</p>
      <ul className={styles.tree}>
        {catalog.departments.map((department) => (
          <li key={department.id}>
            {department.title} ({department.id})
            <ul>
              {department.courses.map((course) => (
                <li key={course.id}>
                  {course.title} ({course.id})
                  <ul>
                    {course.subjects.map((subject) => (
                      <li key={subject.id}>
                        {subject.title}
                        <ul>
                          {subject.quizzes.map((quiz) => (
                            <li key={quiz.id}>
                              <Link href={quizPath({ department, course, subject, quiz })}>{quiz.title}</Link>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </main>
  );
}
