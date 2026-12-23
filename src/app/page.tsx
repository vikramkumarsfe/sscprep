import {
  BarChart3,
  BookOpen,
  Clock,
  FileJson,
  History,
  Repeat,
  Target,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { AutoTagButton } from "@/components/auto-tag-button";
import { DeleteMockButton } from "@/components/delete-mock-button";
import { StartTestButton } from "@/components/start-test-button";
import { TrendChart } from "@/components/trend-chart";
import { analyzeAttempt, buildTrendPoints, findRepeatedMistakes } from "@/lib/analysis";
import { prisma } from "@/lib/db";
import { formatDateShort, formatPercent, formatScore } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const mocks = await prisma.mockTest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      questions: {
        select: {
          id: true,
          externalId: true,
          category: true,
          topic: true,
          correctAnswer: true,
        },
      },
      attempts: {
        orderBy: { attemptNumber: "desc" },
        include: { responses: true },
      },
    },
  });

  const testCount = mocks.length;
  const questionCount = mocks.reduce((acc, m) => acc + m.questions.length, 0);
  const completedAttemptsList = mocks.flatMap((m) =>
    m.attempts
      .filter((a) => a.status !== "IN_PROGRESS")
      .map((a) => {
        const marking = {
          correct: m.correctMark,
          wrong: m.wrongMark,
          unattempted: m.unattemptedMark,
        };
        const summary = analyzeAttempt(m.questions, a.responses, marking, a.totalTimeSeconds);
        return {
          mockTestId: m.id,
          mockName: m.name,
          exam: m.exam,
          attemptId: a.id,
          attemptNumber: a.attemptNumber,
          isImported: a.isImported,
          date: a.finishedAt ?? a.startedAt,
          score: summary.score,
          maxScore: summary.maxScore,
          scorePercent: summary.scorePercent,
          accuracy: summary.accuracy,
          weakCount: summary.weakTopics.length,
        };
      })
  );

  completedAttemptsList.sort((a, b) => b.date.getTime() - a.date.getTime());

  const avgAccuracy =
    completedAttemptsList.length > 0
      ? Math.round(
          (completedAttemptsList.reduce((acc, a) => acc + a.accuracy, 0) /
            completedAttemptsList.length) *
            10
        ) / 10
      : null;

  const totalRepeatedMistakes = mocks.reduce((acc, m) => {
    const done = m.attempts.filter((a) => a.status !== "IN_PROGRESS");
    return acc + findRepeatedMistakes(m.questions, done).length;
  }, 0);

  const trendMock = mocks.find(
    (m) => m.attempts.filter((a) => a.status !== "IN_PROGRESS").length >= 2
  );
  const trendPoints = trendMock
    ? buildTrendPoints(
        trendMock.questions,
        {
          correct: trendMock.correctMark,
          wrong: trendMock.wrongMark,
          unattempted: trendMock.unattemptedMark,
        },
        trendMock.attempts.filter((a) => a.status !== "IN_PROGRESS")
      )
    : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Attempt mock tests, track trends, and focus your study on weak topics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/format" className="btn-secondary">
            <FileJson className="h-4 w-4" />
            Format Guide
          </Link>
          <Link href="/upload" className="btn-primary">
            <Upload className="h-4 w-4" />
            Upload Mock JSON
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="surface p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs sm:text-sm font-medium">Mock Tests</span>
            <Target className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {testCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {questionCount} total questions
          </p>
        </div>
        <div className="surface p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs sm:text-sm font-medium">Completed Attempts</span>
            <BarChart3 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {completedAttemptsList.length}
          </p>
        </div>
        <div className="surface p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs sm:text-sm font-medium">Avg Accuracy</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {avgAccuracy !== null ? formatPercent(avgAccuracy) : "—"}
          </p>
        </div>
        <div className="surface p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs sm:text-sm font-medium">Repeated Misses</span>
            <Repeat className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            {totalRepeatedMistakes}
          </p>
        </div>
      </section>

      {mocks.length === 0 ? (
        <section className="surface p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <BookOpen className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
            No mock tests uploaded yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Upload a JSON question paper (or a past attempt with your answers) to start practising and analysing weak topics.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/upload" className="btn-primary">
              <Upload className="h-4 w-4" />
              Upload Your First Mock
            </Link>
            <Link href="/format" className="btn-secondary">
              <FileJson className="h-4 w-4" />
              View Sample JSON
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Your Mock Tests
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {mocks.map((mock) => {
                const untagged = mock.questions.filter((q) => !q.topic).length;
                const inProgress = mock.attempts.find((a) => a.status === "IN_PROGRESS") ?? null;
                const doneAttempts = mock.attempts.filter((a) => a.status !== "IN_PROGRESS");
                const latestDone = doneAttempts[0] ?? null;

                return (
                  <article key={mock.id} className="surface p-5 flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                          {mock.exam}
                        </span>
                        <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {mock.name}
                        </h3>
                      </div>
                      <DeleteMockButton mockTestId={mock.id} name={mock.name} />
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span>{mock.questions.length} questions</span>
                      <span>{mock.durationMinutes} min</span>
                      <span>
                        +{mock.correctMark} / {mock.wrongMark} / {mock.unattemptedMark}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <History className="h-3.5 w-3.5" />
                        {doneAttempts.length} attempt{doneAttempts.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    {untagged > 0 && (
                      <AutoTagButton mockTestId={mock.id} untaggedCount={untagged} />
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {latestDone
                          ? `Last attempt: ${formatDateShort(latestDone.finishedAt ?? latestDone.startedAt)}`
                          : "Not attempted yet"}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {latestDone && (
                          <Link
                            href={`/attempts/${latestDone.id}/result`}
                            className="btn-secondary px-3 py-1.5 text-xs"
                          >
                            Latest Result
                          </Link>
                        )}
                        {inProgress && (
                          <StartTestButton
                            mockTestId={mock.id}
                            hasInProgress={false}
                            forceNew
                            label="New Attempt"
                          />
                        )}
                        <StartTestButton
                          mockTestId={mock.id}
                          hasInProgress={Boolean(inProgress)}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {completedAttemptsList.length > 0 && (
            <section className="grid gap-6 lg:grid-cols-2">
              <div className="surface overflow-hidden">
                <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Recent Attempts
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Mock</th>
                        <th className="px-4 py-2.5 text-right">Score</th>
                        <th className="px-4 py-2.5 text-right">Acc</th>
                        <th className="px-4 py-2.5 text-right">Weak</th>
                        <th className="px-4 py-2.5 text-right">Links</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {completedAttemptsList.slice(0, 8).map((a) => (
                        <tr key={a.attemptId}>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {a.mockName} <span className="text-slate-400">#{a.attemptNumber}</span>
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateShort(a.date)}
                              {a.isImported ? " · imported" : ""}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap">
                            {formatScore(a.score)}/{formatScore(a.maxScore)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">
                            {formatPercent(a.accuracy)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-rose-600 dark:text-rose-400">
                            {a.weakCount}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                            <Link
                              href={`/attempts/${a.attemptId}/result`}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium text-xs"
                            >
                              Result
                            </Link>
                            <Link
                              href={`/attempts/${a.attemptId}/review?filter=wrong`}
                              className="text-slate-600 dark:text-slate-300 hover:underline text-xs"
                            >
                              Review
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {trendMock && trendPoints.length >= 2 && (
                <div className="surface p-5 space-y-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Progress Trend — {trendMock.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Score % and Accuracy % across completed attempts
                    </p>
                  </div>
                  <TrendChart points={trendPoints} />
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
