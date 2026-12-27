"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  MessageSquareQuote,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from "lucide-react";
import type { GradeResult } from "@/types/grade";

interface GradeResultsProps {
  result: GradeResult;
  questionTitle: string;
  studentName: string;
}

interface ScoreRingCardProps {
  label: string;
  subtitle: string;
  score: number;
  strokeClassName: string;
  textClassName: string;
  badgeText?: string;
}

function ScoreRingCard({
  label,
  subtitle,
  score,
  strokeClassName,
  textClassName,
  badgeText,
}: ScoreRingCardProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex items-center gap-5 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:flex-col sm:items-center sm:gap-3 sm:p-6 sm:text-center">
      <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
        <svg
          className="-rotate-90"
          width="112"
          height="112"
          viewBox="0 0 112 112"
          role="img"
          aria-label={`${label}: ${clamped} percent`}
        >
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            strokeWidth="10"
            className="stroke-surface-muted"
          />
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={`transition-[stroke-dashoffset] duration-700 ease-out ${strokeClassName}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-mono text-2xl font-bold tabular-nums ${textClassName}`}
          >
            {clamped}%
          </span>
        </div>
      </div>

      <div className="space-y-1">
        <h3 className="text-base font-semibold text-foreground">{label}</h3>
        <p className="text-xs leading-relaxed text-muted">{subtitle}</p>
        {badgeText && (
          <span className="mt-1 inline-flex rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-muted">
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
}

export function GradeResults({
  result,
  questionTitle,
  studentName,
}: GradeResultsProps) {
  const [checklistOpen, setChecklistOpen] = useState(false);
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

  const strongScienceNeedsVocab =
    result.conceptScore >= 50 && result.examReadinessScore < 50;

  return (
    <section
      aria-label="Grading results"
      className="space-y-5 pt-2"
    >
      {/* Encouragement & detected style */}
      <div className="rounded-2xl border border-accent/25 bg-accent-soft/35 p-5 dark:bg-accent-soft/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-4 w-4 text-accent-foreground"
              aria-hidden="true"
            />
            <span className="text-xs font-semibold uppercase tracking-wider text-accent-foreground">
              Feedback for {studentName}
            </span>
          </div>
          <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
            Style: {result.detectedStyle}
          </span>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-foreground sm:text-base">
          {result.encouragement}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <button
            type="button"
            onClick={() => setTranscriptOpen((prev) => !prev)}
            aria-expanded={transcriptOpen}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
          >
            <MessageSquareQuote className="h-3.5 w-3.5" aria-hidden="true" />
            {transcriptOpen ? "Hide" : "View"} raw transcript
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                transcriptOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          <Link
            href="/teacher"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-foreground transition-opacity hover:opacity-80"
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            Saved to Teacher Dashboard
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        {transcriptOpen && (
          <p className="mt-3 rounded-xl border border-border bg-surface px-4 py-3 text-xs italic leading-relaxed text-muted">
            &ldquo;{result.transcript || "No transcript returned."}&rdquo;
          </p>
        )}
      </div>

      {/* Top row: Concept Mastery vs Exam Readiness */}
      <div className="grid gap-4 sm:grid-cols-2">
        <ScoreRingCard
          label="Concept Mastery"
          subtitle="How clearly you proved the core science ideas in your own words."
          score={result.conceptScore}
          strokeClassName="stroke-emerald-500 dark:stroke-emerald-400"
          textClassName="text-emerald-700 dark:text-emerald-300"
          badgeText={`${passedCount} of ${totalCount} checkpoints`}
        />
        <ScoreRingCard
          label="Exam Readiness"
          subtitle="How closely your wording matched formal textbook terminology."
          score={result.examReadinessScore}
          strokeClassName="stroke-sky-500 dark:stroke-sky-400"
          textClassName="text-sky-700 dark:text-sky-300"
          badgeText={
            strongScienceNeedsVocab
              ? "Strong Science, Needs Vocabulary"
              : questionTitle
          }
        />
      </div>

      {/* Middle: Slang-to-Exam Bridge */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Slang-to-Exam Bridge
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Your everyday intuition translated directly into textbook terms.
            </p>
          </div>
          <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-muted">
            {result.slangToExamBridge.length}{" "}
            {result.slangToExamBridge.length === 1 ? "bridge" : "bridges"}
          </span>
        </div>

        {result.slangToExamBridge.length > 0 ? (
          <div className="mt-4 grid gap-3">
            {result.slangToExamBridge.map((item, idx) => (
              <div
                key={`${item.studentPhrase}-${item.textbookTerm}-${idx}`}
                className="rounded-xl border border-border bg-surface-muted/50 p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <span className="inline-flex w-fit rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200">
                    &ldquo;{item.studentPhrase}&rdquo;
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 rotate-90 text-muted sm:rotate-0"
                    aria-hidden="true"
                  />
                  <span className="inline-flex w-fit rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent-foreground">
                    {item.textbookTerm}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-muted">
                  {item.whyItMaps}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-border bg-surface-muted/40 px-4 py-3 text-xs text-muted">
            You already used formal terminology throughout — no slang-to-exam
            translations were needed.
          </p>
        )}
      </div>

      {/* Bottom: Exam-Ready Answer + Listen button + Expandable checklist */}
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Exam-Ready Answer
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Rewritten in crisp textbook English using your own reasoning.
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleSpeech}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isSpeaking
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-accent text-white hover:brightness-105 dark:text-slate-950"
            }`}
          >
            {isSpeaking ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Stop
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Listen
              </>
            )}
          </button>
        </div>

        <p className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-4 py-3.5 text-sm leading-relaxed text-foreground">
          {result.polishedAnswer}
        </p>

        {speechError && (
          <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
            {speechError}
          </p>
        )}

        <div className="mt-5 border-t border-border pt-4">
          <button
            type="button"
            onClick={() => setChecklistOpen((prev) => !prev)}
            aria-expanded={checklistOpen}
            className="flex w-full items-center justify-between rounded-xl px-1 py-1 text-left transition-colors hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                Atomic Concept Checklist
              </span>
              <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-muted">
                {passedCount}/{totalCount} passed
              </span>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-muted transition-transform duration-200 ${
                checklistOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {checklistOpen && (
            <ul className="mt-3 space-y-2.5">
              {result.checkpoints.map((cp, idx) => (
                <li
                  key={`${cp.concept}-${idx}`}
                  className={`rounded-xl border p-3.5 ${
                    cp.passed
                      ? "border-emerald-500/25 bg-emerald-500/5"
                      : "border-rose-500/20 bg-rose-500/5"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {cp.passed ? (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-sm font-medium text-foreground">
                        {cp.concept}
                      </p>
                      {cp.studentQuote && (
                        <blockquote className="border-l-2 border-border pl-2.5 text-xs italic text-foreground/80">
                          &ldquo;{cp.studentQuote}&rdquo;
                        </blockquote>
                      )}
                      <p className="text-xs leading-relaxed text-muted">
                        {cp.reason}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
