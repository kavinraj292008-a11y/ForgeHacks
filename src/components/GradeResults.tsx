"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Minus,
  Square,
  Volume2,
} from "lucide-react";
import type { GradeResult } from "@/types/grade";

interface GradeResultsProps {
  result: GradeResult;
  questionTitle: string;
  studentName: string;
}

export function GradeResults({
  result,
  questionTitle,
  studentName,
}: GradeResultsProps) {
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const passedCount = result.checkpoints.filter((c) => c.passed).length;
  const totalCount = result.checkpoints.length;
  const conceptScore = Math.max(0, Math.min(100, Math.round(result.conceptScore)));
  const examScore = Math.max(
    0,
    Math.min(100, Math.round(result.examReadinessScore)),
  );
  const strongScienceNeedsVocab = conceptScore >= 50 && examScore < 50;

  const handleToggleSpeech = () => {
    setSpeechError(null);

    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechError("Text-to-speech isn't supported in this browser.");
      return;
    }

    const synth = window.speechSynthesis;
    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(result.polishedAnswer);
    utterance.lang = "en-US";
    utterance.rate = 0.96;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (event) => {
      setIsSpeaking(false);
      if (event.error === "canceled" || event.error === "interrupted") {
        return;
      }
      setSpeechError("Could not play audio for the exam-ready answer.");
    };

    setIsSpeaking(true);
    synth.speak(utterance);
  };

  return (
    <article
      aria-label="Assessment report"
      className="space-y-12 py-12"
    >
      {/* Header summary */}
      <header className="space-y-4 border-b border-hairline pb-8">
        <p className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
          <span>
            Assessment Sheet · {studentName} · {questionTitle}
          </span>
          <span className="text-clay">{result.detectedStyle}</span>
        </p>

        <p className="max-w-3xl font-serif text-2xl leading-snug text-ink sm:text-3xl">
          {result.encouragement}
        </p>

        <menu className="flex flex-wrap items-center gap-6 pt-1">
          <li>
            <button
              type="button"
              onClick={() => setTranscriptOpen((prev) => !prev)}
              aria-expanded={transcriptOpen}
              className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:underline"
            >
              <span>{transcriptOpen ? "Hide" : "Read"} transcript</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-3.5 w-3.5 transition-transform ${
                  transcriptOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </li>

          <li>
            <Link
              href="/teacher"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-clay focus-visible:outline-none focus-visible:underline"
            >
              <span>Logged to Teacher Matrix</span>
              <ArrowRight className="h-3 w-3 text-clay" aria-hidden="true" />
            </Link>
          </li>
        </menu>

        {transcriptOpen && (
          <blockquote className="mt-4 border-l border-hairline-strong pl-4 text-sm italic leading-relaxed text-ink-muted">
            &ldquo;{result.transcript || "No speech transcript returned."}&rdquo;
          </blockquote>
        )}
      </header>

      {/* Top row: Oversized editorial serif scores split by vertical rule */}
      <section
        aria-label="Scores"
        className="grid border-b border-hairline pb-12 sm:grid-cols-2"
      >
        <figure className="pb-8 sm:pb-0 sm:pr-10">
          <figcaption className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            Concept Mastery
          </figcaption>
          <p className="mt-3 font-serif text-7xl leading-none tracking-tight tabular-nums text-ink sm:text-8xl">
            {conceptScore}
            <span className="ml-1 font-serif text-4xl text-ink-muted">%</span>
          </p>
          <p className="mt-3 font-mono text-xs text-ink-muted">
            {passedCount} of {totalCount} atomic checkpoints proven
          </p>
        </figure>

        <figure className="border-t border-hairline pt-8 sm:border-l sm:border-t-0 sm:pl-10 sm:pt-0">
          <figcaption className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            Exam Readiness
          </figcaption>
          <p className="mt-3 font-serif text-7xl leading-none tracking-tight tabular-nums text-ink sm:text-8xl">
            {examScore}
            <span className="ml-1 font-serif text-4xl text-ink-muted">%</span>
          </p>
          <p
            className={`mt-3 font-mono text-xs ${
              strongScienceNeedsVocab ? "text-clay" : "text-ink-muted"
            }`}
          >
            {strongScienceNeedsVocab
              ? "Strong science — focus on textbook vocabulary"
              : "Formal key-term alignment"}
          </p>
        </figure>
      </section>

      {/* Slang-to-Exam Bridge */}
      <section
        aria-labelledby="bridge-heading"
        className="space-y-6 border-b border-hairline pb-12"
      >
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="bridge-heading"
            className="font-serif text-3xl tracking-tight text-ink sm:text-4xl"
          >
            Slang-to-Exam Bridge
          </h2>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            {result.slangToExamBridge.length}{" "}
            {result.slangToExamBridge.length === 1 ? "mapping" : "mappings"}
          </span>
        </header>

        {result.slangToExamBridge.length > 0 ? (
          <dl className="divide-y divide-hairline border-t border-hairline">
            {result.slangToExamBridge.map((item, idx) => (
              <section
                key={`${item.studentPhrase}-${item.textbookTerm}-${idx}`}
                className="grid gap-3 py-5 md:grid-cols-12 md:items-baseline md:gap-6"
              >
                <dt className="flex flex-wrap items-center gap-3 md:col-span-6">
                  <em className="text-base text-ink-muted">
                    &ldquo;{item.studentPhrase}&rdquo;
                  </em>
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-clay"
                  />
                  <strong className="font-serif text-2xl font-normal tracking-tight text-ink">
                    {item.textbookTerm}
                  </strong>
                </dt>
                <dd className="text-sm leading-relaxed text-ink-muted md:col-span-6">
                  {item.whyItMaps}
                </dd>
              </section>
            ))}
          </dl>
        ) : (
          <p className="border-t border-hairline pt-5 text-sm text-ink-muted">
            No informal-to-formal phrase swaps were needed for this response.
          </p>
        )}
      </section>

      {/* Exam-Ready Answer */}
      <section
        aria-labelledby="polished-heading"
        className="space-y-6 border-b border-hairline pb-12"
      >
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h2
            id="polished-heading"
            className="font-serif text-3xl tracking-tight text-ink sm:text-4xl"
          >
            Exam-Ready Answer
          </h2>

          <button
            type="button"
            onClick={handleToggleSpeech}
            className="inline-flex cursor-pointer items-center gap-2 border-b border-hairline-strong pb-1 font-mono text-xs uppercase tracking-[0.14em] text-ink transition-colors hover:border-clay hover:text-clay focus-visible:outline-none focus-visible:border-clay"
          >
            {isSpeaking ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current text-clay" aria-hidden="true" />
                <span>Stop audio</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-clay" aria-hidden="true" />
                <span>Listen</span>
              </>
            )}
          </button>
        </header>

        <figure className="space-y-3">
          <blockquote className="border-l-2 border-clay py-1 pl-6 font-serif text-2xl leading-relaxed text-ink sm:text-[1.75rem]">
            {result.polishedAnswer || "No polished answer available."}
          </blockquote>
          <figcaption className="pl-6 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            Rewritten in formal exam phrasing from your spoken reasoning
          </figcaption>
        </figure>

        {speechError && (
          <p role="alert" className="font-mono text-xs text-clay">
            {speechError}
          </p>
        )}
      </section>

      {/* Concept Checkpoints */}
      <section aria-labelledby="checkpoints-heading" className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="checkpoints-heading"
            className="font-serif text-3xl tracking-tight text-ink sm:text-4xl"
          >
            Concept Checkpoints
          </h2>

          <button
            type="button"
            onClick={() => setChecklistOpen((prev) => !prev)}
            aria-expanded={checklistOpen}
            className="inline-flex cursor-pointer items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:underline"
          >
            <span>
              {passedCount}/{totalCount} passed ·{" "}
              {checklistOpen ? "Collapse" : "Expand"}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                checklistOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </header>

        {checklistOpen && (
          <ol className="divide-y divide-hairline border-t border-hairline">
            {result.checkpoints.map((cp, idx) => (
              <li
                key={`${cp.concept}-${idx}`}
                className="grid gap-3 py-5 sm:grid-cols-12 sm:items-start sm:gap-6"
              >
                <p className="flex items-center gap-3 font-mono text-xs sm:col-span-2">
                  <span className="text-ink-muted">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {cp.passed ? (
                    <span className="inline-flex items-center gap-1 uppercase tracking-[0.12em] text-ink">
                      <Check className="h-3.5 w-3.5 text-clay" aria-hidden="true" />
                      Pass
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 uppercase tracking-[0.12em] text-ink-muted">
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      Miss
                    </span>
                  )}
                </p>

                <article className="space-y-1.5 sm:col-span-10">
                  <h3 className="text-base font-medium text-ink">
                    {cp.concept}
                  </h3>
                  {cp.studentQuote && (
                    <p className="text-sm italic text-ink/85">
                      &ldquo;{cp.studentQuote}&rdquo;
                    </p>
                  )}
                  <p className="text-sm leading-relaxed text-ink-muted">
                    {cp.reason}
                  </p>
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
