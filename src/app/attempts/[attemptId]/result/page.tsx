import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  MinusCircle,
  Repeat,
  Target,
  TrendingUp,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AutoTagButton } from "@/components/auto-tag-button";
import { StartTestButton } from "@/components/start-test-button";
import { StatusBadge } from "@/components/status-badge";
import { TrendChart } from "@/components/trend-chart";
import {
  WEAK_ACCURACY_THRESHOLD,
  WEAK_SKIP_RATE_THRESHOLD,
  WEAK_TOPIC_MIN_QUESTIONS,
  analyzeAttempt,
  buildTrendPoints,
  findRepeatedMistakes,
  type BreakdownRow,
} from "@/lib/analysis";
import { prisma } from "@/lib/db";
import {
  formatDateTime,
  formatHumanDuration,
  formatPercent,
  formatScore,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

function BreakdownTable({
  rows,
  showCategory,
  attemptId,
}: {
  rows: BreakdownRow[];
  showCategory: boolean;
  attemptId: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-xs sm:text-sm">
        <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <tr>
            <th className="px-4 py-2.5">{showCategory ? "Topic" : "Subject"}</th>
            {showCategory && <th className="px-4 py-2.5">Subject</th>}
            <th className="px-4 py-2.5 text-right">Q</th>
            <th className="px-4 py-2.5 text-right">Correct</th>
            <th className="px-4 py-2.5 text-right">Wrong</th>
            <th className="px-4 py-2.5 text-right">Skip</th>
            <th className="px-4 py-2.5 text-right">Accuracy</th>
            <th className="px-4 py-2.5 text-right">Avg Time</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5">Reason</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row) => (
            <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
              <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                <Link
                  href={`/attempts/${attemptId}/review?${showCategory ? `topic=${encodeURIComponent(row.label)}&category=${encodeURIComponent(row.category ?? "")}` : `category=${encodeURIComponent(row.label)}`}`}
                  className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                >
                  {row.label}
                </Link>
              </td>
              {showCategory && (
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {row.category}
                </td>
              )}
              <td className="px-4 py-2.5 text-right font-mono">{row.total}</td>
              <td className="px-4 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                {row.correct}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-rose-600 dark:text-rose-400">
                {row.wrong}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-slate-500 dark:text-slate-400">
                {row.skipped}
              </td>
              <td className="px-4 py-2.5 text-right font-mono font-medium">
                {row.attempted > 0 ? formatPercent(row.accuracy) : "—"}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {row.totalTimeSeconds > 0 ? formatHumanDuration(row.avgTimeSeconds) : "—"}
              </td>
              <td className="px-4 py-2.5">
                <StatusBadge status={row.status} />
              </td>
              <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {row.reasons.join(" · ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ResultPage(context: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await context.params;

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      mockTest: {
        include: {
          questions: { orderBy: { externalId: "asc" } },
          attempts: {
            where: { status: { in: ["SUBMITTED", "IMPORTED"] } },
            orderBy: { attemptNumber: "asc" },
            include: { responses: true },
          },
        },
      },
      responses: true,
    },
  });

  if (!attempt) {
    notFound();
  }

  if (attempt.status === "IN_PROGRESS") {
    redirect(`/tests/${attempt.mockTestId}/attempt/${attempt.id}`);
  }

  const marking = {
    correct: attempt.mockTest.correctMark,
    wrong: attempt.mockTest.wrongMark,
    unattempted: attempt.mockTest.unattemptedMark,
  };

  const summary = analyzeAttempt(
    attempt.mockTest.questions,
    attempt.responses,
    marking,
    attempt.totalTimeSeconds
  );

  const trends = buildTrendPoints(
    attempt.mockTest.questions,
    marking,
    attempt.mockTest.attempts
  );

  const repeatedMistakes = findRepeatedMistakes(
    attempt.mockTest.questions,
    attempt.mockTest.attempts
  );

  const untaggedCount = attempt.mockTest.questions.filter((q) => !q.topic).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {attempt.mockTest.name}
            </h1>
            <span className="inline-flex rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              Attempt #{attempt.attemptNumber}
            </span>
            {attempt.isImported && (
              <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                Imported
              </span>
            )}
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {attempt.mockTest.exam} · Completed {formatDateTime(attempt.finishedAt ?? attempt.startedAt)} · Marking: +{marking.correct} / {marking.wrong} / {marking.unattempted}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/attempts/${attempt.id}/review`} className="btn-primary">
            <Eye className="h-4 w-4" />
            Review Answers
          </Link>
          <Link href={`/study-plan?attemptId=${attempt.id}`} className="btn-secondary">
            <BookOpen className="h-4 w-4" />
            Study Plan
          </Link>
          <StartTestButton
            mockTestId={attempt.mockTestId}
            hasInProgress={false}
            forceNew
            label="Retake"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <div className="surface p-4 col-span-2 sm:col-span-2 lg:col-span-1 border-indigo-200 dark:border-indigo-800/70">
          <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            <Target className="h-3.5 w-3.5" />
            Score
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono">
            {formatScore(summary.score)}
            <span className="text-sm font-normal text-slate-400">/{formatScore(summary.maxScore)}</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{formatPercent(summary.scorePercent)}</p>
        </div>

        <div className="surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Accuracy
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono">
            {summary.attempted > 0 ? formatPercent(summary.accuracy) : "—"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {summary.attempted}/{summary.totalQuestions} attempted
          </p>
        </div>

        <div className="surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Correct
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
            {summary.correct}
          </p>
        </div>

        <Link href={`/attempts/${attempt.id}/review?filter=wrong`} className="surface p-4 hover:border-rose-400 transition">
          <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            <XCircle className="h-3.5 w-3.5" />
            Wrong
          </div>
          <p className="mt-1.5 text-2xl font-bold text-rose-600 dark:text-rose-400 font-mono">
            {summary.wrong}
          </p>
        </Link>

        <Link href={`/attempts/${attempt.id}/review?filter=skipped`} className="surface p-4 hover:border-amber-400 transition">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <MinusCircle className="h-3.5 w-3.5" />
            Skipped
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-700 dark:text-slate-200 font-mono">
            {summary.skipped}
          </p>
        </Link>

        <Link href={`/attempts/${attempt.id}/review?filter=marked`} className="surface p-4 hover:border-purple-400 transition">
          <div className="flex items-center gap-1.5 text-xs font-medium text-purple-600 dark:text-purple-400">
            <Flag className="h-3.5 w-3.5" />
            Marked
          </div>
          <p className="mt-1.5 text-2xl font-bold text-purple-600 dark:text-purple-400 font-mono">
            {summary.marked}
          </p>
        </Link>

        <div className="surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Time
          </div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 font-mono">
            {summary.totalTimeSeconds > 0 ? formatHumanDuration(summary.totalTimeSeconds) : "—"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {summary.totalTimeSeconds > 0
              ? `Avg ${formatHumanDuration(summary.avgTimePerQuestion)}/Q`
              : "No timing (imported)"}
          </p>
        </div>
      </section>

      {/* Weak Topics Spotlight */}
      <section className="surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Weak Topics ({summary.weakTopics.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Rule: ≥ {WEAK_TOPIC_MIN_QUESTIONS} Qs and accuracy &lt; {WEAK_ACCURACY_THRESHOLD}% or skipped ≥ {WEAK_SKIP_RATE_THRESHOLD}%
          </span>
        </div>

        {summary.weakTopics.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No topics with ≥ {WEAK_TOPIC_MIN_QUESTIONS} questions triggered the weak threshold in this attempt.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {summary.weakTopics.map((topic) => (
              <div
                key={topic.key}
                className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/25 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {topic.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{topic.category}</p>
                  </div>
                  <StatusBadge status="weak" />
                </div>
                <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {topic.reasons.join(" · ")}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {topic.weakQuestionExternalIds.map((qNum) => (
                    <Link
                      key={qNum}
                      href={`/attempts/${attempt.id}/review#q-${qNum}`}
                      className="rounded bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-2 py-0.5 text-[11px] font-mono text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                    >
                      Q{qNum}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {untaggedCount > 0 && (
          <div className="pt-1">
            <AutoTagButton mockTestId={attempt.mockTestId} untaggedCount={untaggedCount} />
          </div>
        )}
      </section>

      {/* Subject-wise Breakdown */}
      <section className="surface overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Subject-wise Breakdown
          </h2>
        </div>
        <BreakdownTable rows={summary.subjectBreakdown} showCategory={false} attemptId={attempt.id} />
      </section>

      {/* Topic-wise Breakdown */}
      <section className="surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Topic-wise Breakdown
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Topics with &lt; {WEAK_TOPIC_MIN_QUESTIONS} questions show “Not enough data”
          </span>
        </div>
        <BreakdownTable rows={summary.topicBreakdown} showCategory attemptId={attempt.id} />
      </section>

      {/* Trend & Repeated Mistakes */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Trend Across Attempts ({trends.length})
              </h2>
            </div>
          </div>

          {trends.length < 2 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Complete or import at least 2 attempts of this mock test to compare score and accuracy trends.
            </p>
          ) : (
            <TrendChart points={trends} />
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <thead className="text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-2 pr-3 text-left">Attempt</th>
                  <th className="py-2 px-3 text-right">Score</th>
                  <th className="py-2 px-3 text-right">Accuracy</th>
                  <th className="py-2 px-3 text-right">W/S</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {trends.map((t) => (
                  <tr
                    key={t.attemptId}
                    className={t.attemptId === attempt.id ? "bg-indigo-50/60 dark:bg-indigo-500/10" : ""}
                  >
                    <td className="py-2 pr-3 font-medium whitespace-nowrap">
                      #{t.attemptNumber} {t.isImported && <span className="text-slate-400">(imported)</span>}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatScore(t.score)}/{formatScore(t.maxScore)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{formatPercent(t.accuracy)}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">
                      {t.wrong}/{t.skipped}
                    </td>
                    <td className="py-2 pl-3 text-right">
                      <Link
                        href={`/attempts/${t.attemptId}/result`}
                        className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-amber-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Repeated Mistakes ({repeatedMistakes.length})
            </h2>
          </div>

          {trends.length < 2 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Repeated mistakes appear once you have 2 or more completed attempts on this mock test.
            </p>
          ) : repeatedMistakes.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              Great job — no questions were missed or skipped across multiple attempts.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {repeatedMistakes.map((m) => (
                <div
                  key={m.questionId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                        Q{m.externalId}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {m.category} · {m.topic ?? "Untagged"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {m.wrongCount > 0 && (
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          Wrong {m.wrongCount}×{m.attemptNumbers.length > 0 ? ` (#${m.attemptNumbers.join(", #")})` : ""}
                        </span>
                      )}
                      {m.wrongCount > 0 && m.skippedCount > 0 && " · "}
                      {m.skippedCount > 0 && <span>Skipped {m.skippedCount}×</span>}
                    </p>
                  </div>
                  <Link
                    href={`/attempts/${attempt.id}/review#q-${m.externalId}`}
                    className="btn-secondary px-2.5 py-1 text-xs shrink-0"
                  >
                    Review
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
