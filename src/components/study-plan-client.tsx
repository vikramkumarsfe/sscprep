"use client";

import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckSquare,
  Loader2,
  Sparkles,
  Square,
  Target,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { cn, formatDateShort } from "@/lib/utils";

export interface StudyAttemptOption {
  id: string;
  mockTestId: string;
  mockName: string;
  exam: string;
  attemptNumber: number;
  date: string;
  weakTopics: Array<{
    key: string;
    label: string;
    category: string;
    reasons: string[];
    questionIds: number[];
  }>;
}

export interface StudyPlanDTO {
  id: string;
  mockTestId: string | null;
  attemptId: string | null;
  title: string;
  provider: string;
  model: string;
  createdAt: string;
  items: Array<{
    id: string;
    order: number;
    topic: string;
    category: string;
    priority: "high" | "medium" | "low" | string;
    whyWeak: string;
    questionIds: number[];
    whatToRead: string;
    practiceGoal: string;
    isCompleted: boolean;
  }>;
}

interface StudyPlanClientProps {
  attempts: StudyAttemptOption[];
  initialPlans: StudyPlanDTO[];
  initialAttemptId?: string;
  llmStatus: { configured: boolean; provider: string; model: string };
}

export function StudyPlanClient({
  attempts,
  initialPlans,
  initialAttemptId,
  llmStatus,
}: StudyPlanClientProps) {
  const [selectedAttemptId, setSelectedAttemptId] = useState(
    initialAttemptId && attempts.some((a) => a.id === initialAttemptId)
      ? initialAttemptId
      : attempts[0]?.id ?? ""
  );
  const [plans, setPlans] = useState<StudyPlanDTO[]>(initialPlans);
  const [activePlanId, setActivePlanId] = useState<string>(initialPlans[0]?.id ?? "");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAttempt = attempts.find((a) => a.id === selectedAttemptId) ?? null;
  const activePlan = plans.find((p) => p.id === activePlanId) ?? plans[0] ?? null;

  async function handleGenerate() {
    if (!selectedAttemptId) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/llm/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: selectedAttemptId }),
      });
      const data = await res.json();
      if (!res.ok || !data.plan) {
        setError(data.error ?? "Failed to generate study plan.");
        return;
      }
      const created = data.plan as StudyPlanDTO;
      setPlans((prev) => [created, ...prev]);
      setActivePlanId(created.id);
    } catch {
      setError("Network error while generating study plan. Analysis data is unaffected.");
    } finally {
      setGenerating(false);
    }
  }

  async function toggleItem(planId: string, itemId: string, nextValue: boolean) {
    setPlans((prev) =>
      prev.map((p) =>
        p.id === planId
          ? {
              ...p,
              items: p.items.map((it) =>
                it.id === itemId ? { ...it, isCompleted: nextValue } : it
              ),
            }
          : p
      )
    );
    try {
      const res = await fetch(`/api/study-plans/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: nextValue }),
      });
      if (!res.ok) {
        throw new Error("failed");
      }
    } catch {
      // revert on failure
      setPlans((prev) =>
        prev.map((p) =>
          p.id === planId
            ? {
                ...p,
                items: p.items.map((it) =>
                  it.id === itemId ? { ...it, isCompleted: !nextValue } : it
                ),
              }
            : p
        )
      );
    }
  }

  if (attempts.length === 0) {
    return (
      <div className="surface p-10 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
          <BookOpen className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Complete a mock test first
        </h2>
        <p className="mx-auto max-w-md text-sm text-slate-600 dark:text-slate-400">
          Once you submit or import at least one attempt, you can inspect weak topics and generate a prioritised study list.
        </p>
        <div className="pt-2">
          <Link href="/" className="btn-primary">
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const completedCount = activePlan
    ? activePlan.items.filter((i) => i.isCompleted).length
    : 0;

  return (
    <div className="space-y-6">
      {!llmStatus.configured && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <p className="font-semibold">
              AI generator is offline (no API key configured in <code className="font-mono">.env</code>)
            </p>
            <p className="mt-0.5 text-amber-800/90 dark:text-amber-300/90">
              Provider set to <code className="font-mono">{llmStatus.provider}</code> /{" "}
              <code className="font-mono">{llmStatus.model}</code>. Deterministic weak-topic analysis below still works completely without an API key.
            </p>
          </div>
        </div>
      )}

      {/* Generator panel */}
      <section className="surface p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="attempt-select" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Source Attempt
            </label>
            <select
              id="attempt-select"
              value={selectedAttemptId}
              onChange={(e) => setSelectedAttemptId(e.target.value)}
              className="input-field"
            >
              {attempts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.mockName} — Attempt #{a.attemptNumber} ({formatDateShort(a.date)} ·{" "}
                  {a.weakTopics.length} weak topic{a.weakTopics.length === 1 ? "" : "s"})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || !selectedAttemptId}
            className="btn-primary whitespace-nowrap"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Generate Study Plan
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Uses deterministic weak-topic stats and sends them to{" "}
          <code className="font-mono">{llmStatus.provider}</code> (
          <code className="font-mono">{llmStatus.model}</code>) for strict JSON ordering, reading suggestions, and practice goals.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}
      </section>

      {/* Deterministic Weak Topics Snapshot (always works without LLM) */}
      {selectedAttempt && (
        <section className="surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Weak Topics Detected in {selectedAttempt.mockName} #{selectedAttempt.attemptNumber}
            </h2>
            <Link
              href={`/attempts/${selectedAttempt.id}/result`}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open Full Result →
            </Link>
          </div>

          {selectedAttempt.weakTopics.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No topics with ≥ 3 questions hit the weak threshold in this attempt.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {selectedAttempt.weakTopics.map((wt) => (
                <div
                  key={wt.key}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {wt.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{wt.category}</p>
                    </div>
                    <StatusBadge status="weak" />
                  </div>
                  <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                    {wt.reasons.join(" · ")}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {wt.questionIds.map((qNum) => (
                      <Link
                        key={qNum}
                        href={`/attempts/${selectedAttempt.id}/review#q-${qNum}`}
                        className="rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-mono hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-300"
                      >
                        Q{qNum}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Saved AI Study Plans */}
      {plans.length > 0 && activePlan && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {activePlan.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generated {formatDateShort(activePlan.createdAt)} via {activePlan.provider} (
                {activePlan.model}) · {completedCount}/{activePlan.items.length} done
              </p>
            </div>

            {plans.length > 1 && (
              <select
                value={activePlan.id}
                onChange={(e) => setActivePlanId(e.target.value)}
                aria-label="Switch saved study plan"
                className="input-field sm:w-64 text-xs"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({formatDateShort(p.createdAt)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-4">
            {activePlan.items.map((item) => (
              <article
                key={item.id}
                className={cn(
                  "surface p-5 space-y-3 transition",
                  item.isCompleted && "opacity-70"
                )}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleItem(activePlan.id, item.id, !item.isCompleted)}
                    aria-label={item.isCompleted ? "Mark incomplete" : "Mark complete"}
                    className="mt-0.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer shrink-0"
                  >
                    {item.isCompleted ? (
                      <CheckSquare className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Square className="h-5 w-5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                        {item.order}
                      </span>
                      <h3
                        className={cn(
                          "text-base font-semibold text-slate-900 dark:text-slate-100",
                          item.isCompleted && "line-through"
                        )}
                      >
                        {item.topic}
                      </h3>
                      <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {item.category}
                      </span>
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
                          item.priority === "high"
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                            : item.priority === "medium"
                            ? "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        )}
                      >
                        {item.priority} priority
                      </span>
                    </div>

                    <div className="grid gap-3 md:grid-cols-3 text-xs sm:text-sm">
                      <div className="rounded-lg bg-rose-50/60 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/60 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                          Why it’s weak
                        </p>
                        <p className="mt-1 text-slate-700 dark:text-slate-200">{item.whyWeak}</p>
                        {item.questionIds.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {item.questionIds.map((qNum) =>
                              activePlan.attemptId ? (
                                <Link
                                  key={qNum}
                                  href={`/attempts/${activePlan.attemptId}/review#q-${qNum}`}
                                  className="rounded bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 text-[11px] font-mono text-rose-700 dark:text-rose-300 hover:underline"
                                >
                                  Q{qNum}
                                </Link>
                              ) : (
                                <span
                                  key={qNum}
                                  className="rounded bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 text-[11px] font-mono"
                                >
                                  Q{qNum}
                                </span>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          What to read
                        </p>
                        <p className="mt-1 text-slate-700 dark:text-slate-200">{item.whatToRead}</p>
                      </div>

                      <div className="rounded-lg bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-100 dark:border-indigo-900/60 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                          <Target className="h-3.5 w-3.5" />
                          Practice goal
                        </p>
                        <p className="mt-1 text-slate-700 dark:text-slate-200">{item.practiceGoal}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
