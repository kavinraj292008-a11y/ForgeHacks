"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  CartesianGrid,
  Label,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  ArrowLeft,
  AudioWaveform,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import type { StemQuestion } from "@/data/questions";
import {
  QUADRANT_META,
  SEED_SUBMISSIONS,
  getQuadrantKey,
  loadSubmissions,
  resetSubmissionsToSeed,
  subscribeSubmissions,
  type QuadrantKey,
  type StudentSubmission,
} from "@/lib/submissions";
import { ThemeToggle } from "@/components/theme-toggle";

interface TeacherDashboardProps {
  questions: StemQuestion[];
}

const QUADRANT_BADGE_CLASS: Record<QuadrantKey, string> = {
  "strong-science":
    "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  "exam-ready":
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  "needs-support":
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  "rote-memorizer":
    "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
};

interface PlotSubmission extends StudentSubmission {
  plotExamReadiness: number;
  plotConceptScore: number;
}

function hashToUnitInterval(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

function jitterWithinQuadrant(score: number, id: string, salt: string): number {
  const offset = (hashToUnitInterval(`${id}:${salt}`) * 2 - 1) * 1.5;
  const raw = score + offset;
  if (score >= 50) {
    return Math.max(50.5, Math.min(99.5, raw));
  }
  return Math.max(0.5, Math.min(49.5, raw));
}

function toPlotPoint(entry: StudentSubmission): PlotSubmission {
  return {
    ...entry,
    plotExamReadiness: jitterWithinQuadrant(
      entry.examReadinessScore,
      entry.id,
      "x",
    ),
    plotConceptScore: jitterWithinQuadrant(entry.conceptScore, entry.id, "y"),
  };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: StudentSubmission }>;
}

function StudentScatterTooltip({ active, payload }: CustomTooltipProps) {
  const student = payload?.[0]?.payload;
  if (!active || !student) return null;

  const quadrant = QUADRANT_META[getQuadrantKey(student.conceptScore, student.examReadinessScore)];

  return (
    <div className="min-w-52 rounded-xl border border-border bg-surface p-3.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">
          {student.studentName}
        </span>
        {!student.isMock ? (
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
            Live
          </span>
        ) : (
          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-muted">
            Demo
          </span>
        )}
      </div>

      <p className="mt-0.5 text-muted">
        {student.questionTitle} · {student.detectedStyle}
      </p>

      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border pt-2.5">
        <div>
          <span className="block text-[10px] uppercase tracking-wider text-muted">
            Concept
          </span>
          <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
            {student.conceptScore}%
          </span>
        </div>
        <div>
          <span className="block text-[10px] uppercase tracking-wider text-muted">
            Exam Ready
          </span>
          <span className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400">
            {student.examReadinessScore}%
          </span>
        </div>
      </div>

      <span
        className={`mt-2.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${QUADRANT_BADGE_CLASS[quadrant.key]}`}
      >
        {quadrant.label}
      </span>
    </div>
  );
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function TeacherDashboard({ questions }: TeacherDashboardProps) {
  const isClient = useIsClient();
  const [topicFilter, setTopicFilter] = useState<string>("all");

  const submissions = useSyncExternalStore(
    subscribeSubmissions,
    loadSubmissions,
    () => SEED_SUBMISSIONS,
  );

  const filtered = useMemo(() => {
    if (topicFilter === "all") return submissions;
    return submissions.filter((entry) => entry.questionId === topicFilter);
  }, [submissions, topicFilter]);

  const mockPoints = useMemo(
    () => filtered.filter((entry) => Boolean(entry.isMock)).map(toPlotPoint),
    [filtered],
  );
  const livePoints = useMemo(
    () => filtered.filter((entry) => !entry.isMock).map(toPlotPoint),
    [filtered],
  );

  const quadrantCounts = useMemo(() => {
    const counts: Record<QuadrantKey, number> = {
      "strong-science": 0,
      "exam-ready": 0,
      "needs-support": 0,
      "rote-memorizer": 0,
    };
    for (const entry of filtered) {
      counts[getQuadrantKey(entry.conceptScore, entry.examReadinessScore)] += 1;
    }
    return counts;
  }, [filtered]);

  const totalLiveCount = useMemo(
    () => submissions.filter((entry) => !entry.isMock).length,
    [submissions],
  );

  const sortedTableRows = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (Boolean(a.isMock) !== Boolean(b.isMock)) {
        return a.isMock ? 1 : -1;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [filtered]);

  const quadrantOrder: QuadrantKey[] = [
    "strong-science",
    "exam-ready",
    "needs-support",
    "rote-memorizer",
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent-foreground">
              <AudioWaveform className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <span className="text-base font-semibold tracking-tight text-foreground">
                Slang<span className="text-accent-foreground">2</span>STEM
              </span>
              <p className="hidden text-[11px] text-muted sm:block">
                Teacher Diagnostic Matrix
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Student View</span>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-8 sm:px-8 sm:py-10">
        {/* Heading + Filters */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-muted">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {filtered.length} submission{filtered.length === 1 ? "" : "s"}
                {totalLiveCount > 0 ? ` · ${totalLiveCount} live` : ""}
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Concept Mastery vs. Exam Readiness
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Spot students in the highlighted top-left quadrant who truly get
              the science in everyday words and just need formal exam
              vocabulary.
            </p>
          </div>

          {totalLiveCount > 0 && (
            <button
              type="button"
              onClick={resetSubmissionsToSeed}
              className="inline-flex h-9 w-fit items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset demo data
            </button>
          )}
        </section>

        {/* Topic filter pills */}
        <div
          role="group"
          aria-label="Filter submissions by topic"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => setTopicFilter("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              topicFilter === "all"
                ? "bg-foreground text-background"
                : "border border-border bg-surface text-muted hover:text-foreground"
            }`}
          >
            All Topics
          </button>
          {questions.map((question) => (
            <button
              key={question.id}
              type="button"
              onClick={() => setTopicFilter(question.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                topicFilter === question.id
                  ? "bg-foreground text-background"
                  : "border border-border bg-surface text-muted hover:text-foreground"
              }`}
            >
              {question.title}
            </button>
          ))}
        </div>

        {/* Quadrant summary cards */}
        <section
          aria-label="Quadrant counts"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {quadrantOrder.map((key) => {
            const meta = QUADRANT_META[key];
            const isHighlighted = Boolean(meta.highlighted);
            return (
              <div
                key={key}
                className={`rounded-2xl border p-4 transition-colors ${
                  isHighlighted
                    ? "border-amber-500/45 bg-amber-500/10 shadow-xs dark:border-amber-400/40 dark:bg-amber-400/10"
                    : "border-border bg-surface"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-xs font-semibold leading-snug ${
                      isHighlighted
                        ? "text-amber-900 dark:text-amber-200"
                        : "text-foreground"
                    }`}
                  >
                    {meta.label}
                  </span>
                  <span
                    className={`font-mono text-xl font-bold tabular-nums ${
                      isHighlighted
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-foreground"
                    }`}
                  >
                    {quadrantCounts[key]}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  {meta.description}
                </p>
                {isHighlighted && (
                  <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    High-leverage coaching zone
                  </span>
                )}
              </div>
            );
          })}
        </section>

        {/* ScatterChart Card */}
        <section className="rounded-3xl border border-border bg-surface p-4 shadow-xs sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">
              Diagnostic Quadrant Scatter Plot
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full bg-indigo-500/80"
                  aria-hidden="true"
                />
                Seeded demo ({mockPoints.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-3 w-3 rounded-full bg-teal-500 ring-2 ring-teal-500/30"
                  aria-hidden="true"
                />
                Live submissions ({livePoints.length})
              </span>
            </div>
          </div>

          <div className="h-[430px] w-full">
            {isClient ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart
                  margin={{ top: 20, right: 24, bottom: 28, left: 16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    opacity={0.8}
                  />

                  {/* Highlighted Top-Left Quadrant */}
                  <ReferenceArea
                    x1={0}
                    x2={50}
                    y1={50}
                    y2={100}
                    fill="#f59e0b"
                    fillOpacity={0.14}
                    stroke="#d97706"
                    strokeOpacity={0.55}
                    strokeDasharray="6 4"
                    strokeWidth={1.5}
                    ifOverflow="extendDomain"
                  >
                    <Label
                      value="★ Strong Science, Needs Vocabulary"
                      position="insideTopLeft"
                      offset={12}
                      fill="#b45309"
                      fontSize={12}
                      fontWeight={700}
                    />
                  </ReferenceArea>

                  {/* Top-Right Quadrant */}
                  <ReferenceArea
                    x1={50}
                    x2={100}
                    y1={50}
                    y2={100}
                    fill="#10b981"
                    fillOpacity={0.05}
                    ifOverflow="extendDomain"
                  >
                    <Label
                      value="Exam Ready"
                      position="insideTopRight"
                      offset={12}
                      fill="var(--muted)"
                      fontSize={12}
                      fontWeight={600}
                    />
                  </ReferenceArea>

                  {/* Bottom-Left Quadrant */}
                  <ReferenceArea
                    x1={0}
                    x2={50}
                    y1={0}
                    y2={50}
                    fill="#f43f5e"
                    fillOpacity={0.04}
                    ifOverflow="extendDomain"
                  >
                    <Label
                      value="Needs 1-on-1 Support"
                      position="insideBottomLeft"
                      offset={12}
                      fill="var(--muted)"
                      fontSize={12}
                      fontWeight={600}
                    />
                  </ReferenceArea>

                  {/* Bottom-Right Quadrant */}
                  <ReferenceArea
                    x1={50}
                    x2={100}
                    y1={0}
                    y2={50}
                    fill="#6366f1"
                    fillOpacity={0.05}
                    ifOverflow="extendDomain"
                  >
                    <Label
                      value="Rote Memorizer"
                      position="insideBottomRight"
                      offset={12}
                      fill="var(--muted)"
                      fontSize={12}
                      fontWeight={600}
                    />
                  </ReferenceArea>

                  <ReferenceLine
                    x={50}
                    stroke="var(--muted)"
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                  />
                  <ReferenceLine
                    y={50}
                    stroke="var(--muted)"
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                  />

                  <XAxis
                    type="number"
                    dataKey="plotExamReadiness"
                    name="Exam Readiness"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tick={{ fill: "var(--muted)", fontSize: 12 }}
                    stroke="var(--border)"
                  >
                    <Label
                      value="Exam Readiness (0–100)"
                      position="bottom"
                      offset={10}
                      fill="var(--foreground)"
                      fontSize={12}
                      fontWeight={600}
                    />
                  </XAxis>

                  <YAxis
                    type="number"
                    dataKey="plotConceptScore"
                    name="Concept Mastery"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tick={{ fill: "var(--muted)", fontSize: 12 }}
                    stroke="var(--border)"
                  >
                    <Label
                      value="Concept Mastery (0–100)"
                      angle={-90}
                      position="insideLeft"
                      offset={0}
                      style={{ textAnchor: "middle" }}
                      fill="var(--foreground)"
                      fontSize={12}
                      fontWeight={600}
                    />
                  </YAxis>

                  <ZAxis range={[120, 120]} />

                  <Tooltip
                    cursor={{
                      strokeDasharray: "3 3",
                      stroke: "var(--muted)",
                      strokeOpacity: 0.5,
                    }}
                    content={<StudentScatterTooltip />}
                  />

                  <Scatter
                    name="Seeded students"
                    data={mockPoints}
                    fill="#6366f1"
                    fillOpacity={0.82}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />

                  <Scatter
                    name="Live submissions"
                    data={livePoints}
                    fill="#0d9488"
                    stroke="#ccfbf1"
                    strokeWidth={3}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl bg-surface-muted/40 text-xs text-muted">
                Loading diagnostic chart...
              </div>
            )}
          </div>
        </section>

        {/* Submissions table */}
        <section className="overflow-hidden rounded-3xl border border-border bg-surface shadow-xs">
          <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
            <h2 className="text-sm font-semibold text-foreground">
              Submissions Ledger
            </h2>
            <span className="text-xs text-muted">
              Live entries appear automatically from the student page
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/50 text-xs font-medium uppercase tracking-wider text-muted">
                  <th className="px-5 py-3 sm:px-6">Student</th>
                  <th className="px-4 py-3">Topic</th>
                  <th className="px-4 py-3">Style</th>
                  <th className="px-4 py-3 text-right">Concept</th>
                  <th className="px-4 py-3 text-right">Exam Ready</th>
                  <th className="px-5 py-3 sm:px-6">Quadrant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedTableRows.map((entry) => {
                  const quadrant =
                    QUADRANT_META[
                      getQuadrantKey(
                        entry.conceptScore,
                        entry.examReadinessScore,
                      )
                    ];
                  return (
                    <tr
                      key={entry.id}
                      className={`transition-colors hover:bg-surface-muted/40 ${
                        !entry.isMock ? "bg-accent-soft/15" : ""
                      }`}
                    >
                      <td className="px-5 py-3.5 font-medium text-foreground sm:px-6">
                        <div className="flex items-center gap-2">
                          <span>{entry.studentName}</span>
                          {!entry.isMock && (
                            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                              Live
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-muted">
                        {entry.questionTitle}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-muted">
                        {entry.detectedStyle}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {entry.conceptScore}%
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                        {entry.examReadinessScore}%
                      </td>
                      <td className="px-5 py-3.5 sm:px-6">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${QUADRANT_BADGE_CLASS[quadrant.key]}`}
                        >
                          {quadrant.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {sortedTableRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-8 text-center text-sm text-muted"
                    >
                      No submissions found for this topic yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
