import type { Metadata } from "next";
import type { ReactNode } from "react";
import "katex/dist/katex.min.css";
import { OfflineSupport } from "@/components/offline-support";
import { allQuizLocations, quizPath } from "@/lib/quiz-catalog";

export const metadata: Metadata = {
  title: "Self-Efficacy Adaptive Feedback Quizzes",
  description: "",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const quizPaths = allQuizLocations().map(quizPath);
  return (
    <html lang="en">
      <body>
        {children}
        <OfflineSupport quizPaths={quizPaths} />
      </body>
    </html>
  );
}
