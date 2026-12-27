"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type { StemQuestion } from "@/data/questions";
import type { GradeResult } from "@/types/grade";
import { saveSubmission } from "@/lib/submissions";
import { ThemeToggle } from "@/components/theme-toggle";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { GradeResults } from "@/components/GradeResults";

interface StudentHomeProps {
  questions: StemQuestion[];
}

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

  const activeIndex = Math.max(
    0,
    questions.findIndex((q) => q.id === selectedId),
  );
  const activeQuestion = questions[activeIndex] ?? questions[0];

  if (!activeQuestion) {
    return null;
  }

  const handleQuestionChange = (nextId: string) => {
    setSelectedId(nextId);
    setGradeResult(null);
    setShowDetails(false);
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
    <>
      <header className="border-b border-hairline">
        <nav
          aria-label="Primary"
          className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-6 sm:px-10"
        >
          <Link
            href="/"
            className="font-serif text-2xl tracking-tight text-ink"
          >
            Slang<em className="text-clay">2</em>STEM
          </Link>

          <menu className="flex items-center gap-6 sm:gap-8">
            <li>
              <Link
                href="/"
                aria-current="page"
                className="border-b border-clay pb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink"
              >
                Student Studio
              </Link>
            </li>
            <li>
              <Link
                href="/teacher"
                className="pb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
              >
                Teacher Matrix
              </Link>
            </li>
            <li>
              <ThemeToggle />
            </li>
          </menu>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 pb-20 sm:px-10">
        <section
          aria-labelledby="question-heading"
          className="grid border-b border-hairline lg:grid-cols-12"
        >
          <aside className="flex flex-col justify-between gap-10 py-10 lg:col-span-5 lg:border-r lg:border-hairline lg:py-14 lg:pr-12">
            <header className="space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">
                {String(activeIndex + 1).padStart(2, "0")} /{" "}
                {activeQuestion.subject}
              </p>
              <h1
                id="question-heading"
                className="font-serif text-5xl leading-[1.03] tracking-tight text-ink sm:text-6xl"
              >
                {activeQuestion.title}
              </h1>
              <p className="max-w-md text-base leading-relaxed text-ink-muted">
                {activeQuestion.prompt}
              </p>
            </header>

            <fieldset className="space-y-6 border-t border-hairline pt-8">
              <legend className="sr-only">Session details</legend>

              <label htmlFor="question-select" className="block space-y-2">
                <span className="block font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  Topic
                </span>
                <span className="relative block">
                  <select
                    id="question-select"
                    value={activeQuestion.id}
                    disabled={isRecorderBusy}
                    onChange={(e) => handleQuestionChange(e.target.value)}
                    className="w-full cursor-pointer appearance-none rounded-none border-b border-hairline-strong bg-transparent py-2.5 pr-8 text-base font-medium text-ink transition-colors hover:bg-surface/60 focus-visible:border-clay focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {questions.map((question) => (
                      <option
                        key={question.id}
                        value={question.id}
                        className="bg-canvas text-ink"
                      >
                        {question.subject} — {question.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  />
                </span>
              </label>

              <label htmlFor="student-name" className="block space-y-2">
                <span className="block font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  Speaker
                </span>
                <input
                  id="student-name"
                  type="text"
                  maxLength={40}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="w-full rounded-none border-b border-hairline-strong bg-transparent py-2.5 text-base text-ink placeholder:text-ink-muted/65 transition-colors hover:bg-surface/60 focus-visible:border-clay focus-visible:outline-none"
                />
              </label>
            </fieldset>
          </aside>

          <section className="border-t border-hairline py-10 lg:col-span-7 lg:border-t-0 lg:py-14 lg:pl-12">
            <VoiceRecorder
              key={activeQuestion.id}
              questionId={activeQuestion.id}
              questionTitle={activeQuestion.title}
              onGraded={handleGraded}
              onBusyChange={setIsRecorderBusy}
            />
          </section>
        </section>

        {gradeResult && (
          <GradeResults
            key={resultKey}
            result={gradeResult}
            questionTitle={activeQuestion.title}
            studentName={gradedForName}
          />
        )}

        <section
          aria-label="Reference rubric"
          className="border-t border-hairline pt-8"
        >
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
            className="inline-flex cursor-pointer items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:underline"
          >
            <span>
              {showDetails ? "Hide" : "Inspect"} grading rubric (
              {activeQuestion.atomicConcepts.length} checkpoints)
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showDetails ? "rotate-180" : ""
              }`}
            />
          </button>

          {showDetails && (
            <article className="mt-6 grid gap-10 border-t border-hairline pt-8 md:grid-cols-2">
              <section className="space-y-4">
                <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  Atomic concepts
                </h2>
                <ol className="divide-y divide-hairline">
                  {activeQuestion.atomicConcepts.map((concept, idx) => (
                    <li
                      key={concept}
                      className="flex items-baseline gap-4 py-3 text-sm text-ink"
                    >
                      <span className="font-mono text-[11px] text-clay">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span>{concept}</span>
                    </li>
                  ))}
                </ol>
              </section>

              <figure className="space-y-4 md:border-l md:border-hairline md:pl-10">
                <figcaption className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  Model textbook reference
                </figcaption>
                <blockquote className="border-l-2 border-clay pl-5 font-serif text-xl leading-relaxed text-ink">
                  {activeQuestion.modelAnswer}
                </blockquote>
              </figure>
            </article>
          )}
        </section>
      </main>
    </>
  );
}
