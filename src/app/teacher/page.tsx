import type { Metadata } from "next";
import { STEM_QUESTIONS } from "@/data/questions";
import { TeacherDashboard } from "@/components/TeacherDashboard";

export const metadata: Metadata = {
  title: "Teacher Dashboard — Slang2STEM",
  description:
    "Diagnostic quadrant matrix comparing Concept Mastery against Exam Readiness.",
};

export default function TeacherPage() {
  return <TeacherDashboard questions={STEM_QUESTIONS} />;
}
