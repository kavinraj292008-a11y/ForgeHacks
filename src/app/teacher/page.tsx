import type { Metadata } from "next";
import { STEM_QUESTIONS } from "@/data/questions";
import { TeacherDashboard } from "@/components/TeacherDashboard";

export const metadata: Metadata = {
  title: "Teacher Matrix — Slang2STEM",
  description:
    "Editorial diagnostic quadrant matrix comparing Concept Mastery against Exam Readiness.",
};

export default function TeacherPage() {
  return <TeacherDashboard questions={STEM_QUESTIONS} />;
}
