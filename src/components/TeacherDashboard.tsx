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
import { ArrowRight, Trash2 } from "lucide-react";
import type { StemQuestion } from "@/data/questions";
import {
  QUADRANT_META,
  clearSubmissions,
  getEmptySubmissionsSnapshot,
  getQuadrantKey,
  loadSubmissions,
  subscribeSubmissions,
  type QuadrantKey,
  type StudentSubmission,
} from "@/lib/submissions";
import { ThemeToggle } from "@/components/theme-toggle";

interface TeacherDashboardProps {
  questions: StemQuestion[];
}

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

  const quadrant =
    QUADRANT_META[
      getQuadrantKey(student.conceptScore, student.examReadinessScore)
    ];

  return (
    <article className="min-w-52 rounded-sm border border-hairline-strong bg-canvas p-4 text-xs">
      <header className="flex items-baseline justify-between gap-3 border-b border-hairline pb-2">
        <strong className="font-serif text-lg font-normal text-ink">
          {student.studentName}
        </strong>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
          {student.detectedStyle}
        </span>
      </header>

      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted">
        {student.questionTitle}
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-hairline pt-2.5">
        <section>
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Concept
          </dt>
          <dd className="font-serif text-2xl leading-tight text-ink">
            {student.conceptScore}%
          </dd>
        </section>
        <section className="border-l border-hairline pl-3">
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Exam Ready
          </dt>
          <dd className="font-serif text-2xl leading-tight text-ink">
            {student.examReadinessScore}%
          </dd>
        </section>
      </dl>

      <p
        className={`mt-2.5 border-t border-hairline pt-2 font-mono text-[10px] uppercase tracking-[0.1em] ${
          quadrant.highlighted ? "text-clay" : "text-ink-muted"
        }`}
      >
        {quadrant.label}
      </p>
    </article>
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
    getEmptySubmissionsSnapshot,
  );

  const filtered = useMemo(() => {
    if (topicFilter === "all") return submissions;
    return submissions.filter((entry) => entry.questionId === topicFilter);
  }, [submissions, topicFilter]);

  const plotPoints = useMemo(() => filtered.map(toPlotPoint), [filtered]);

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

  const sortedTableRows = useMemo(() => {
    return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [filtered]);

  const quadrantOrder: QuadrantKey[] = [
    "strong-science",
    "exam-ready",
    "needs-support",
    "rote-memorizer",
  ];

  const hasAnySubmissions = submissions.length > 0;

  return (
    <>
      <header className="border-b border-hairline">
        <nav
          aria-label="Primary"
          className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-6 sm:px-10"
        >
          <Link href="/" className="font-serif text-2xl tracking-tight text-ink">
            Slang<em className="text-clay">2</em>STEM
          </Link>

          <menu className="flex items-center gap-6 sm:gap-8">
            <li>
              <Link
                href="/"
                className="pb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
              >
                Student Studio
              </Link>
            </li>
            <li>
              <Link
                href="/teacher"
                aria-current="page"
                className="border-b border-clay pb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink"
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

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-6 py-12 sm:px-10 sm:py-14">
        {/* Heading + Topic filter strip */}
        <section className="space-y-8 border-b border-hairline pb-8">
          <header className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <article className="space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">
                Diagnostic Cohort View
              </p>
              <h1 className="font-serif text-4xl leading-tight tracking-tight text-ink sm:text-5xl">
                Teacher Matrix
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
                Plots Concept Mastery against Exam Readiness so students who
                already grasp the science stand out immediately.
              </p>
            </article>

            {hasAnySubmissions && (
              <button
                type="button"
                onClick={clearSubmissions}
                className="inline-flex w-fit cursor-pointer items-center gap-2 border-b border-hairline-strong pb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:border-clay hover:text-clay focus-visible:outline-none"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear history
              </button>
            )}
          </header>

          <nav
            aria-label="Filter submissions by topic"
            className="flex flex-wrap items-center gap-6"
          >
            <button
              type="button"
              onClick={() => setTopicFilter("all")}
              aria-pressed={topicFilter === "all"}
              className={`cursor-pointer pb-1 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                topicFilter === "all"
                  ? "border-b border-ink text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              All Topics ({submissions.length})
            </button>
            {questions.map((question) => (
              <button
                key={question.id}
                type="button"
                onClick={() => setTopicFilter(question.id)}
                aria-pressed={topicFilter === question.id}
                className={`cursor-pointer pb-1 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                  topicFilter === question.id
                    ? "border-b border-ink text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {question.title}
              </button>
            ))}
          </nav>
        </section>

        {/* Flat KPI Strip separated by vertical hairlines */}
        <section aria-label="Quadrant summary">
          <dl className="grid border-y border-hairline sm:grid-cols-2 lg:grid-cols-4">
            {quadrantOrder.map((key, idx) => {
              const meta = QUADRANT_META[key];
              const isHighlighted = Boolean(meta.highlighted);
              return (
                <article
                  key={key}
                  className={`flex flex-col justify-between gap-3 py-6 ${
                    idx > 0
                      ? "border-t border-hairline sm:border-t-0"
                      : ""
                  } ${
                    idx % 2 === 1 ? "sm:border-l sm:border-hairline sm:pl-6" : ""
                  } ${
                    idx === 2
                      ? "sm:border-t sm:border-hairline lg:border-l lg:border-t-0 lg:pl-6"
                      : ""
                  } ${
                    idx === 3 ? "sm:border-t sm:border-hairline lg:border-t-0" : ""
                  } ${idx < 3 ? "lg:pr-6" : ""} ${
                    isHighlighted ? "border-t-2 border-t-clay lg:pr-6" : ""
                  }`}
                >
                  <dt
                    className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
                      isHighlighted ? "text-clay" : "text-ink-muted"
                    }`}
                  >
                    {meta.label}
                  </dt>
                  <dd className="space-y-1">
                    <span
                      className={`block font-serif text-5xl leading-none tabular-nums ${
                        isHighlighted ? "text-clay" : "text-ink"
                      }`}
                    >
                      {quadrantCounts[key]}
                    </span>
                    <span className="block text-xs leading-relaxed text-ink-muted">
                      {meta.description}
                    </span>
                  </dd>
                </article>
              );
            })}
          </dl>
        </section>

        {!hasAnySubmissions ? (
          <section
            aria-label="Empty submissions state"
            className="flex flex-col items-start gap-5 border-b border-hairline py-16 sm:py-24"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
              No submissions recorded yet
            </p>
            <h2 className="max-w-xl font-serif text-4xl leading-tight text-ink sm:text-5xl">
              Your diagnostic matrix fills automatically as students speak.
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-ink-muted sm:text-base">
              Record and grade your first explanation in the Student Studio to
              plot Concept Mastery against Exam Readiness here.
            </p>
            <Link
              href="/"
              className="mt-2 inline-flex items-center gap-2.5 rounded-sm bg-ink px-6 py-3.5 text-sm font-medium tracking-wide text-button-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              <span>Open Student Studio</span>
              <ArrowRight className="h-4 w-4 text-clay" aria-hidden="true" />
            </Link>
          </section>
        ) : (
          <>
            {/* Spacious 2x2 Quadrant ScatterChart */}
            <section
              aria-labelledby="matrix-chart-heading"
              className="space-y-6 border-b border-hairline pb-12"
            >
              <header className="flex flex-wrap items-baseline justify-between gap-3">
                <h2
                  id="matrix-chart-heading"
                  className="font-serif text-3xl tracking-tight text-ink"
                >
                  Quadrant Distribution
                </h2>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                  {filtered.length} plotted{" "}
                  {filtered.length === 1 ? "submission" : "submissions"} ·
                  tooltip shows exact scores
                </p>
              </header>

              <figure className="h-[440px] w-full">
                {isClient ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart
                      margin={{ top: 20, right: 24, bottom: 32, left: 16 }}
                    >
                      <CartesianGrid
                        strokeDasharray="2 4"
                        stroke="var(--hairline)"
                      />

                      {/* Highlighted Top-Left Quadrant */}
                      <ReferenceArea
                        x1={0}
                        x2={50}
                        y1={50}
                        y2={100}
                        fill="var(--clay)"
                        fillOpacity={0.14}
                        stroke="var(--clay)"
                        strokeOpacity={0.5}
                        strokeDasharray="5 4"
                        strokeWidth={1}
                        ifOverflow="extendDomain"
                      >
                        <Label
                          value="STRONG SCIENCE, NEEDS VOCABULARY"
                          position="insideTopLeft"
                          offset={12}
                          fill="var(--clay)"
                          fontSize={10}
                          fontFamily="var(--font-mono)"
                          fontWeight={600}
                        />
                      </ReferenceArea>

                      <ReferenceArea
                        x1={50}
                        x2={100}
                        y1={50}
                        y2={100}
                        fill="transparent"
                        ifOverflow="extendDomain"
                      >
                        <Label
                          value="EXAM READY"
                          position="insideTopRight"
                          offset={12}
                          fill="var(--ink-muted)"
                          fontSize={10}
                          fontFamily="var(--font-mono)"
                        />
                      </ReferenceArea>

                      <ReferenceArea
                        x1={0}
                        x2={50}
                        y1={0}
                        y2={50}
                        fill="transparent"
                        ifOverflow="extendDomain"
                      >
                        <Label
                          value="NEEDS 1-ON-1 SUPPORT"
                          position="insideBottomLeft"
                          offset={12}
                          fill="var(--ink-muted)"
                          fontSize={10}
                          fontFamily="var(--font-mono)"
                        />
                      </ReferenceArea>

                      <ReferenceArea
                        x1={50}
                        x2={100}
                        y1={0}
                        y2={50}
                        fill="transparent"
                        ifOverflow="extendDomain"
                      >
                        <Label
                          value="ROTE MEMORIZER"
                          position="insideBottomRight"
                          offset={12}
                          fill="var(--ink-muted)"
                          fontSize={10}
                          fontFamily="var(--font-mono)"
                        />
                      </ReferenceArea>

                      <ReferenceLine
                        x={50}
                        stroke="var(--hairline-strong)"
                        strokeWidth={1}
                      />
                      <ReferenceLine
                        y={50}
                        stroke="var(--hairline-strong)"
                        strokeWidth={1}
                      />

                      <XAxis
                        type="number"
                        dataKey="plotExamReadiness"
                        name="Exam Readiness"
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        tick={{
                          fill: "var(--ink-muted)",
                          fontSize: 11,
                          fontFamily: "var(--font-mono)",
                        }}
                        stroke="var(--hairline-strong)"
                        tickLine={{ stroke: "var(--hairline-strong)" }}
                      >
                        <Label
                          value="EXAM READINESS (0–100)"
                          position="bottom"
                          offset={12}
                          fill="var(--ink)"
                          fontSize={11}
                          fontFamily="var(--font-mono)"
                        />
                      </XAxis>

                      <YAxis
                        type="number"
                        dataKey="plotConceptScore"
                        name="Concept Mastery"
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        tick={{
                          fill: "var(--ink-muted)",
                          fontSize: 11,
                          fontFamily: "var(--font-mono)",
                        }}
                        stroke="var(--hairline-strong)"
                        tickLine={{ stroke: "var(--hairline-strong)" }}
                      >
                        <Label
                          value="CONCEPT MASTERY (0–100)"
                          angle={-90}
                          position="insideLeft"
                          offset={0}
                          style={{ textAnchor: "middle" }}
                          fill="var(--ink)"
                          fontSize={11}
                          fontFamily="var(--font-mono)"
                        />
                      </YAxis>

                      <ZAxis range={[130, 130]} />

                      <Tooltip
                        cursor={{
                          strokeDasharray: "3 3",
                          stroke: "var(--ink-muted)",
                          strokeOpacity: 0.45,
                        }}
                        content={<StudentScatterTooltip />}
                      />

                      <Scatter
                        name="Submissions"
                        data={plotPoints}
                        fill="var(--ink)"
                        fillOpacity={0.9}
                        stroke="var(--canvas)"
                        strokeWidth={2}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="flex h-full items-center justify-center border border-hairline font-mono text-xs uppercase tracking-[0.14em] text-ink-muted">
                    Loading diagnostic chart…
                  </p>
                )}
              </figure>
            </section>

            {/* Semantic Submissions Table */}
            <section aria-labelledby="ledger-heading" className="space-y-5">
              <header className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="ledger-heading"
                  className="font-serif text-3xl tracking-tight text-ink"
                >
                  Submissions Ledger
                </h2>
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                  Stored locally in this browser
                </span>
              </header>

              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-y border-hairline-strong font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Speaker
                    </th>
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Topic
                    </th>
                    <th
                      scope="col"
                      className="hidden py-3 pr-4 font-medium sm:table-cell"
                    >
                      Style
                    </th>
                    <th scope="col" className="py-3 pr-4 text-right font-medium">
                      Concept
                    </th>
                    <th scope="col" className="py-3 pr-4 text-right font-medium">
                      Exam Ready
                    </th>
                    <th scope="col" className="py-3 font-medium">
                      Quadrant
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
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
                        className="transition-colors hover:bg-surface/60"
                      >
                        <td className="py-4 pr-4 font-medium text-ink">
                          {entry.studentName}
                        </td>
                        <td className="py-4 pr-4 text-sm text-ink-muted">
                          {entry.questionTitle}
                        </td>
                        <td className="hidden py-4 pr-4 font-mono text-xs text-ink-muted sm:table-cell">
                          {entry.detectedStyle}
                        </td>
                        <td className="py-4 pr-4 text-right font-mono text-sm tabular-nums text-ink">
                          {entry.conceptScore}%
                        </td>
                        <td className="py-4 pr-4 text-right font-mono text-sm tabular-nums text-ink">
                          {entry.examReadinessScore}%
                        </td>
                        <td
                          className={`py-4 font-mono text-[11px] uppercase tracking-[0.1em] ${
                            quadrant.highlighted
                              ? "text-clay"
                              : "text-ink-muted"
                          }`}
                        >
                          {quadrant.shortLabel}
                        </td>
                      </tr>
                    );
                  })}
                  {sortedTableRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center font-mono text-xs uppercase tracking-[0.12em] text-ink-muted"
                      >
                        No submissions recorded for this topic yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          </>
        )}
      </main>
    </>
  );
}
