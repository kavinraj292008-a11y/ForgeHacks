"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Atom,
  AudioWaveform,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Code2,
  Dna,
  User,
} from "lucide-react";
import type { StemQuestion, StemSubject } from "@/data/questions";
import type { GradeResult } from "@/types/grade";
import { saveSubmission } from "@/lib/submissions";
import { ThemeToggle } from "@/components/theme-toggle";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { GradeResults } from "@/components/GradeResults";

interface StudentHomeProps {
  questions: StemQuestion[];
}

const SUBJECT_META: Record<
  StemSubject,
  {
    icon: typeof Dna;
    badgeClass: string;
  }
> = {
  Biology: {
    icon: Dna,
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/20",
  },
  Physics: {
    icon: Atom,
    badgeClass:
      "bg-sky-500/10 text-sky-700 ring-sky-500/20 dark:bg-sky-400/10 dark:text-sky-300 dark:ring-sky-400/20",
  },
  "Computer Science": {
    icon: Code2,
    badgeClass:
      "bg-violet-500/10 text-violet-700 ring-violet-500/20 dark:bg-violet-400/10 dark:text-violet-300 dark:ring-violet-400/20",
  },
};

function isGradeResult(value: unknown): value is GradeResult {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<GradeResult>;
  return (
    typeof candidate.conceptScore === "number" &&
    typeof candidate.examReadinessScore === "number" &&
    typeof candidate.polishedAnswer === "string" &&
    Array.isArray(candidate.checkpoints) &&
    Array.isArray(candidate.slangToExamBridge)
  );
}

export function StudentHome({ questions }: StudentHomeProps) {
  const [selectedId, setSelectedId] = useState<string>(questions[0]?.id ?? "");
  const [studentName, setStudentName] = useState<string>("");
  const [showDetails, setShowDetails] = useState(false);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [gradedForName, setGradedForName] = useState<string>("");
  const [resultKey, setResultKey] = useState(0);
  const [isRecorderBusy, setIsRecorderBusy] = useState(false);

  const activeQuestion =
    questions.find((q) => q.id === selectedId) ?? questions[0];

  if (!activeQuestion) {
    return null;
  }

  const subjectMeta = SUBJECT_META[activeQuestion.subject];
  const SubjectIcon = subjectMeta.icon;

  const handleQuestionChange = (nextId: string) => {
    setSelectedId(nextId);
    setGradeResult(null);
  };

  const handleGraded = (payload: unknown) => {
    if (!isGradeResult(payload)) return;

    const resolvedName = studentName.trim() || "Anonymous Student";
    setGradeResult(payload);
    setGradedForName(resolvedName);
    setResultKey((prev) => prev + 1);

    saveSubmission({
      studentName: resolvedName,
      questionId: activeQuestion.id,
      questionTitle: activeQuestion.title,
      subject: activeQuestion.subject,
      conceptScore: payload.conceptScore,
      examReadinessScore: payload.examReadinessScore,
      detectedStyle: payload.detectedStyle || "Casual English",
    });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between gap-3 px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent-foreground">
              <AudioWaveform className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <span className="text-base font-semibold tracking-tight text-foreground">
                Slang<span className="text-accent-foreground">2</span>STEM
              </span>
              <p className="hidden text-[11px] text-muted sm:block">
                Everyday words. Real concepts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/teacher"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <BarChart3
                className="h-3.5 w-3.5 text-accent-foreground"
                aria-hidden="true"
              />
              <span>Teacher View</span>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-5 py-10 sm:px-8 sm:py-12">
        <section aria-labelledby="question-heading" className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-5">
            <div className="space-y-2 sm:col-span-3">
              <label
                htmlFor="question-select"
                className="block text-xs font-medium uppercase tracking-wider text-muted"
              >
                Choose a topic
              </label>
              <div className="relative">
                <select
                  id="question-select"
                  value={activeQuestion.id}
                  disabled={isRecorderBusy}
                  onChange={(e) => handleQuestionChange(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-border bg-surface py-3 pl-4 pr-11 text-sm font-medium text-foreground shadow-xs transition-colors hover:border-accent/60 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {questions.map((question) => (
                    <option key={question.id} value={question.id}>
                      {question.subject} — {question.title}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <label
                htmlFor="student-name"
                className="block text-xs font-medium uppercase tracking-wider text-muted"
              >
                Your name / alias
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  id="student-name"
                  type="text"
                  maxLength={40}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g., Maya R."
                  className="w-full rounded-xl border border-border bg-surface py-3 pl-10 pr-3.5 text-sm text-foreground shadow-xs placeholder:text-muted/70 transition-colors hover:border-accent/60 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                />
              </div>
            </div>
          </div>

          <div className="text-center sm:pt-1">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${subjectMeta.badgeClass}`}
            >
              <SubjectIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {activeQuestion.subject}
            </span>
            <h1
              id="question-heading"
              className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
            >
              {activeQuestion.title}
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">
              {activeQuestion.prompt}
            </p>
          </div>
        </section>

        <VoiceRecorder
          key={activeQuestion.id}
          questionId={activeQuestion.id}
          questionTitle={activeQuestion.title}
          onGraded={handleGraded}
          onBusyChange={setIsRecorderBusy}
        />

        {gradeResult && (
          <GradeResults
            key={resultKey}
            result={gradeResult}
            questionTitle={activeQuestion.title}
            studentName={gradedForName}
          />
        )}

        <section aria-label="Question reference details" className="text-center">
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {showDetails ? "Hide" : "Preview"} checkpoints &amp; textbook answer
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showDetails ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {showDetails && (
            <div className="mt-4 grid gap-4 rounded-2xl border border-border bg-surface p-5 text-left shadow-xs sm:grid-cols-2 sm:p-6">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Atomic concepts ({activeQuestion.atomicConcepts.length})
                </h2>
                <ul className="mt-3 space-y-2">
                  {activeQuestion.atomicConcepts.map((concept) => (
                    <li
                      key={concept}
                      className="flex items-start gap-2 text-sm text-foreground"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent-foreground"
                        aria-hidden="true"
                      />
                      <span>{concept}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-border pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Model textbook answer
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {activeQuestion.modelAnswer}
                </p>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
