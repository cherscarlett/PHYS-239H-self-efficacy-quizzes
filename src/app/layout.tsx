import type { Metadata } from "next";
import { Old_Standard_TT } from "next/font/google";
import type { ReactNode } from "react";
import "katex/dist/katex.min.css";
import "./globals.css";
import { OfflineSupport } from "@/components/offline-support";
import { allQuizLocations, quizPath } from "@/lib/quiz-catalog";

const oldStandardTT = Old_Standard_TT({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Self-Efficacy Adaptive Feedback Quizzes",
  description: "",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const quizPaths = allQuizLocations().map(quizPath);
  return (
    <html lang="en" className={oldStandardTT.className}>
      <body>
        {children}
        <OfflineSupport quizPaths={quizPaths} />
      </body>
    </html>
  );
}
