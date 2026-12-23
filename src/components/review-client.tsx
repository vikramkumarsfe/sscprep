"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  MinusCircle,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { CodeText } from "@/components/code-text";
import { cn, formatHumanDuration } from "@/lib/utils";
import type { OptionKey } from "@/lib/validation";

export interface LlmExplanationData {
  summary: string;
  whyYourAnswerIsWrong: string;
  stepByStep: string[];
  keyTakeaway: string;
}

export interface ReviewQuestionItem {
  id: string;
  externalId: number;
  text: string;
  options: Record<OptionKey, string>;
  correctAnswer: OptionKey;
  selectedAnswer: OptionKey | null;
  isMarkedForReview: boolean;
  timeSpentSeconds: number;
  category: string;
  topic: string | null;
  topicSource: string | null;
  explanation: string | null;
  llmExplanation: LlmExplanationData | null;
  verifiedStatus: "match" | "mismatch" | "uncertain" | null;
  verifiedAnswer: OptionKey | null;
  verifiedConfidence: string | null;
  verifiedReasoning: string | null;
}

export type ReviewFilter = "all" | "wrong" | "skipped" | "marked" | "correct" | "mismatch";

interface ReviewClientProps {
  attemptId: string;
  items: ReviewQuestionItem[];
  initialFilter: ReviewFilter;
  initialCategory?: string;
  initialTopic?: string;
  enableLlmActions?: boolean;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export function ReviewClient({
  attemptId,
  items: initialItems,
  initialFilter,
  initialCategory = "ALL",
  initialTopic = "ALL",
  enableLlmActions = false,
}: ReviewClientProps) {
  const [items, setItems] = useState(initialItems);
  const [filter, setFilter] = useState<ReviewFilter>(initialFilter);
  const [category, setCategory] = useState(initialCategory);
  const [topic, setTopic] = useState(initialTopic);
  const [loadingExplain, setLoadingExplain] = useState<Record<string, boolean>>({});
  const [loadingVerify, setLoadingVerify] = useState<Record<string, boolean>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))).sort(),
    [items]
  );

  const topics = useMemo(() => {
    const base = category === "ALL" ? items : items.filter((i) => i.category === category);
    return Array.from(new Set(base.map((i) => i.topic ?? "Untagged"))).sort();
  }, [items, category]);

  const counts = useMemo(() => {
    let wrong = 0;
    let skipped = 0;
    let marked = 0;
    let correct = 0;
    let mismatch = 0;
    for (const q of items) {
      if (!q.selectedAnswer) skipped += 1;
      else if (q.selectedAnswer === q.correctAnswer) correct += 1;
      else wrong += 1;
      if (q.isMarkedForReview) marked += 1;
      if (q.verifiedStatus === "mismatch") mismatch += 1;
    }
    return { all: items.length, wrong, skipped, marked, correct, mismatch };
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((q) => {
      if (category !== "ALL" && q.category !== category) return false;
      const tLabel = q.topic ?? "Untagged";
      if (topic !== "ALL" && tLabel !== topic) return false;

      if (filter === "wrong") return Boolean(q.selectedAnswer) && q.selectedAnswer !== q.correctAnswer;
      if (filter === "skipped") return !q.selectedAnswer;
      if (filter === "marked") return q.isMarkedForReview;
      if (filter === "correct") return q.selectedAnswer === q.correctAnswer;
      if (filter === "mismatch") return q.verifiedStatus === "mismatch";
      return true;
    });
  }, [items, filter, category, topic]);

  async function handleExplain(questionId: string) {
    setLoadingExplain((prev) => ({ ...prev, [questionId]: true }));
    setActionErrors((prev) => ({ ...prev, [questionId]: "" }));
    try {
      const res = await fetch("/api/llm/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, attemptId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionErrors((prev) => ({ ...prev, [questionId]: data.error ?? "Explanation failed." }));
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === questionId ? { ...item, llmExplanation: data.explanation } : item
        )
      );
    } catch {
      setActionErrors((prev) => ({ ...prev, [questionId]: "Network error while calling AI." }));
    } finally {
      setLoadingExplain((prev) => ({ ...prev, [questionId]: false }));
    }
  }

  async function handleVerify(questionId: string) {
    setLoadingVerify((prev) => ({ ...prev, [questionId]: true }));
    setActionErrors((prev) => ({ ...prev, [questionId]: "" }));
    try {
      const res = await fetch("/api/llm/verify-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionErrors((prev) => ({ ...prev, [questionId]: data.error ?? "Verification failed." }));
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === questionId
            ? {
                ...item,
                verifiedStatus: data.status,
                verifiedAnswer: data.solvedAnswer,
                verifiedConfidence: data.confidence,
                verifiedReasoning: data.reasoning,
              }
            : item
        )
      );
    } catch {
      setActionErrors((prev) => ({ ...prev, [questionId]: "Network error while verifying." }));
    } finally {
      setLoadingVerify((prev) => ({ ...prev, [questionId]: false }));
    }
  }

  const tabs: Array<{ key: ReviewFilter; label: string; count: number; color?: string }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "wrong", label: "Wrong", count: counts.wrong, color: "text-rose-600 dark:text-rose-400" },
    { key: "skipped", label: "Skipped", count: counts.skipped },
    { key: "marked", label: "Marked", count: counts.marked, color: "text-purple-600 dark:text-purple-400" },
    { key: "correct", label: "Correct", count: counts.correct, color: "text-emerald-600 dark:text-emerald-400" },
    { key: "mismatch", label: "Key Mismatch", count: counts.mismatch, color: "text-amber-600 dark:text-amber-400" },
  ];

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="surface p-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer",
                filter === t.key
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              )}
            >
              <span className={filter === t.key ? "" : t.color}>{t.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-mono",
                  filter === t.key
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                )}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setTopic("ALL");
            }}
            aria-label="Filter by subject"
            className="input-field sm:w-56"
          >
            <option value="ALL">All subjects</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            aria-label="Filter by topic"
            className="input-field sm:w-56"
          >
            <option value="ALL">All topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <span className="sm:ml-auto self-center text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            Showing {filtered.length} of {items.length} questions
          </span>
        </div>
      </div>

      {/* Question Cards */}
      {filtered.length === 0 ? (
        <div className="surface p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No questions match the selected filters.
        </div>
      ) : (
        <div className="space-y-5">
          {filtered.map((q) => {
            const isCorrect = q.selectedAnswer === q.correctAnswer;
            const isSkipped = !q.selectedAnswer;
            const isWrong = Boolean(q.selectedAnswer) && !isCorrect;

            return (
              <article
                key={q.id}
                id={`q-${q.externalId}`}
                className="surface p-5 sm:p-6 space-y-4 scroll-mt-24"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-lg bg-slate-900 dark:bg-slate-700 px-2.5 py-1 text-xs font-bold font-mono text-white">
                      Q{q.externalId}
                    </span>
                    <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {q.category}
                    </span>
                    <span className="inline-flex rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      {q.topic ?? "Untagged"}
                      {q.topicSource === "llm" && " (AI)"}
                    </span>
                    {isCorrect && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Correct
                      </span>
                    )}
                    {isWrong && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                        <XCircle className="h-3.5 w-3.5" />
                        Wrong
                      </span>
                    )}
                    {isSkipped && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <MinusCircle className="h-3.5 w-3.5" />
                        Skipped
                      </span>
                    )}
                    {q.isMarkedForReview && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 dark:bg-purple-500/15 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                        <Flag className="h-3.5 w-3.5" />
                        Marked
                      </span>
                    )}
                    {q.verifiedStatus === "mismatch" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Possible Key Mismatch
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {q.timeSpentSeconds > 0 ? formatHumanDuration(q.timeSpentSeconds) : "—"}
                  </span>
                </div>

                <div className="text-sm sm:text-base text-slate-900 dark:text-slate-100">
                  <CodeText text={q.text} />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {OPTION_KEYS.map((key) => {
                    const isAnswerKey = key === q.correctAnswer;
                    const isUserPick = key === q.selectedAnswer;
                    const isWrongPick = isUserPick && !isAnswerKey;
                    return (
                      <div
                        key={key}
                        className={cn(
                          "flex items-start gap-2.5 rounded-lg border p-3 text-sm",
                          isAnswerKey
                            ? "border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/35"
                            : isWrongPick
                            ? "border-rose-400 dark:border-rose-700 bg-rose-50/70 dark:bg-rose-950/35"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                            isAnswerKey
                              ? "bg-emerald-600 text-white"
                              : isWrongPick
                              ? "bg-rose-600 text-white"
                              : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                          )}
                        >
                          {key}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                            {q.options[key]}
                          </span>
                          <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold">
                            {isAnswerKey && (
                              <span className="text-emerald-700 dark:text-emerald-300">
                                Answer Key
                              </span>
                            )}
                            {isUserPick && (
                              <span
                                className={
                                  isAnswerKey
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : "text-rose-700 dark:text-rose-300"
                                }
                              >
                                Your Answer
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Provided Explanation
                    </p>
                    <p className="mt-1 text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {q.explanation}
                    </p>
                  </div>
                )}

                {q.verifiedStatus && (
                  <div
                    className={cn(
                      "rounded-lg border p-3.5 text-sm space-y-1",
                      q.verifiedStatus === "mismatch"
                        ? "border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/35"
                        : q.verifiedStatus === "match"
                        ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                    )}
                  >
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4" />
                      {q.verifiedStatus === "mismatch"
                        ? `Key check flagged mismatch — AI solved "${q.verifiedAnswer}" vs stored key "${q.correctAnswer}" (never changed automatically)`
                        : q.verifiedStatus === "match"
                        ? `Key verified — AI independently solved "${q.verifiedAnswer}" (matches key)`
                        : `Verification uncertain — AI suggested "${q.verifiedAnswer}"`}
                      {q.verifiedConfidence && (
                        <span className="font-normal opacity-80">({q.verifiedConfidence} confidence)</span>
                      )}
                    </p>
                    {q.verifiedReasoning && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                        {q.verifiedReasoning}
                      </p>
                    )}
                  </div>
                )}

                {q.llmExplanation && (
                  <div className="rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 text-sm space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" />
                      AI Explanation (Cached)
                    </p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {q.llmExplanation.summary}
                    </p>
                    {q.llmExplanation.whyYourAnswerIsWrong && (
                      <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                        <span className="font-semibold">Why your answer missed: </span>
                        {q.llmExplanation.whyYourAnswerIsWrong}
                      </p>
                    )}
                    {q.llmExplanation.stepByStep.length > 0 && (
                      <ol className="list-decimal list-inside space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                        {q.llmExplanation.stepByStep.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    )}
                    <p className="text-xs text-indigo-800 dark:text-indigo-200 bg-white/70 dark:bg-slate-900/60 rounded-md px-3 py-2 border border-indigo-100 dark:border-indigo-900">
                      <span className="font-semibold">Key takeaway: </span>
                      {q.llmExplanation.keyTakeaway}
                    </p>
                  </div>
                )}

                {enableLlmActions && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!q.llmExplanation && (isWrong || isSkipped) && (
                        <button
                          type="button"
                          onClick={() => void handleExplain(q.id)}
                          disabled={loadingExplain[q.id]}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          {loadingExplain[q.id] ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                          )}
                          Explain with AI
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleVerify(q.id)}
                        disabled={loadingVerify[q.id]}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        {loadingVerify[q.id] ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                        )}
                        {q.verifiedStatus ? "Re-verify Answer Key" : "Verify Answer Key"}
                      </button>
                    </div>
                    {actionErrors[q.id] && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">
                        {actionErrors[q.id]}
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
