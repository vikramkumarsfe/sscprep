"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Eraser,
  Flag,
  LayoutGrid,
  Loader2,
  Send,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodeText } from "@/components/code-text";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn, formatDuration } from "@/lib/utils";
import type { OptionKey } from "@/lib/validation";

export interface TestQuestionClient {
  id: string;
  externalId: number;
  text: string;
  options: Record<OptionKey, string>;
  category: string;
  topic: string | null;
}

export interface TestResponseClient {
  questionId: string;
  selectedAnswer: OptionKey | null;
  isMarkedForReview: boolean;
  isVisited: boolean;
  timeSpentSeconds: number;
}

interface TestRunnerProps {
  attemptId: string;
  attemptNumber: number;
  mockTest: {
    id: string;
    name: string;
    exam: string;
    durationMinutes: number;
    marking: { correct: number; wrong: number; unattempted: number };
  };
  initialRemainingSeconds: number;
  questions: TestQuestionClient[];
  initialResponses: TestResponseClient[];
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

function getPaletteStatus(r: TestResponseClient | undefined) {
  if (!r || !r.isVisited) return "not_visited" as const;
  if (r.selectedAnswer && r.isMarkedForReview) return "answered_marked" as const;
  if (r.isMarkedForReview) return "marked" as const;
  if (r.selectedAnswer) return "answered" as const;
  return "not_answered" as const;
}

export function TestRunner({
  attemptId,
  attemptNumber,
  mockTest,
  initialRemainingSeconds,
  questions,
  initialResponses,
}: TestRunnerProps) {
  const router = useRouter();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(initialRemainingSeconds);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [responsesMap, setResponsesMap] = useState<Record<string, TestResponseClient>>(() => {
    const map: Record<string, TestResponseClient> = {};
    for (const q of questions) {
      map[q.id] = {
        questionId: q.id,
        selectedAnswer: null,
        isMarkedForReview: false,
        isVisited: false,
        timeSpentSeconds: 0,
      };
    }
    for (const r of initialResponses) {
      map[r.questionId] = r;
    }
    if (questions[0] && map[questions[0].id]) {
      map[questions[0].id].isVisited = true;
    }
    return map;
  });

  const currentQuestion = questions[currentIndex];
  const currentResponse = responsesMap[currentQuestion.id];

  // Track unsynced seconds spent on the active question
  const pendingTimeRef = useRef<Record<string, number>>({});
  const currentQuestionIdRef = useRef(currentQuestion.id);
  const autoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);

  currentQuestionIdRef.current = currentQuestion.id;

  const persistResponse = useCallback(
    async (
      payload: {
        questionId: string;
        selectedAnswer?: OptionKey | null;
        isMarkedForReview?: boolean;
        isVisited?: boolean;
        timeDeltaSeconds?: number;
      },
      options?: { keepalive?: boolean; useBeacon?: boolean }
    ) => {
      if (submittingRef.current) return;

      if (options?.useBeacon && typeof navigator !== "undefined" && "sendBeacon" in navigator) {
        const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
        navigator.sendBeacon(`/api/attempts/${attemptId}/response`, blob);
        return;
      }

      setSaveState("saving");
      try {
        const res = await fetch(`/api/attempts/${attemptId}/response`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: Boolean(options?.keepalive),
        });
        if (!res.ok) {
          setSaveState("error");
          return;
        }
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    },
    [attemptId]
  );

  const flushQuestionTime = useCallback(
    async (questionId: string, options?: { keepalive?: boolean; useBeacon?: boolean }) => {
      const delta = pendingTimeRef.current[questionId] ?? 0;
      if (delta <= 0) return;
      pendingTimeRef.current[questionId] = 0;
      await persistResponse({ questionId, timeDeltaSeconds: delta }, options);
    },
    [persistResponse]
  );

  const submitTest = useCallback(
    async (reason: "manual" | "timeout") => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);

      const qId = currentQuestionIdRef.current;
      const delta = pendingTimeRef.current[qId] ?? 0;
      pendingTimeRef.current[qId] = 0;

      // Flush any other questions with pending deltas
      const extraFlushes = Object.entries(pendingTimeRef.current)
        .filter(([id, secs]) => id !== qId && secs > 0)
        .map(async ([id, secs]) => {
          pendingTimeRef.current[id] = 0;
          await fetch(`/api/attempts/${attemptId}/response`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questionId: id, timeDeltaSeconds: secs }),
          }).catch(() => undefined);
        });

      await Promise.all(extraFlushes);

      try {
        const res = await fetch(`/api/attempts/${attemptId}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason,
            lastQuestionId: qId,
            lastTimeDeltaSeconds: delta,
          }),
        });
        if (!res.ok) {
          submittingRef.current = false;
          setSubmitting(false);
          setSubmitError("Could not submit test. Please try again.");
          return;
        }
        router.push(`/attempts/${attemptId}/result`);
        router.refresh();
      } catch {
        submittingRef.current = false;
        setSubmitting(false);
        setSubmitError("Network error while submitting. Please retry.");
      }
    },
    [attemptId, router]
  );

  // Per-second countdown & active-question stopwatch
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));

      if (!document.hidden && !submittingRef.current) {
        const qId = currentQuestionIdRef.current;
        pendingTimeRef.current[qId] = (pendingTimeRef.current[qId] ?? 0) + 1;
        setResponsesMap((prev) => {
          const existing = prev[qId];
          if (!existing) return prev;
          return {
            ...prev,
            [qId]: { ...existing, timeSpentSeconds: existing.timeSpentSeconds + 1 },
          };
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Auto-submit when timer hits 0
  useEffect(() => {
    if (remainingSeconds <= 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void submitTest("timeout");
    }
  }, [remainingSeconds, submitTest]);

  // Periodic time flush every 10 seconds
  useEffect(() => {
    const flusher = window.setInterval(() => {
      void flushQuestionTime(currentQuestionIdRef.current);
    }, 10000);
    return () => window.clearInterval(flusher);
  }, [flushQuestionTime]);

  // Flush on tab hide / unload
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        void flushQuestionTime(currentQuestionIdRef.current, { useBeacon: true });
      }
    };
    const onBeforeUnload = () => {
      void flushQuestionTime(currentQuestionIdRef.current, { useBeacon: true });
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flushQuestionTime]);

  const goToQuestion = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= questions.length || nextIndex === currentIndex) return;
      const prevQ = questions[currentIndex];
      const nextQ = questions[nextIndex];
      const delta = pendingTimeRef.current[prevQ.id] ?? 0;
      pendingTimeRef.current[prevQ.id] = 0;

      if (delta > 0) {
        void persistResponse({ questionId: prevQ.id, timeDeltaSeconds: delta });
      }

      setCurrentIndex(nextIndex);
      setPaletteOpen(false);

      setResponsesMap((prev) => {
        const existing = prev[nextQ.id];
        if (!existing || existing.isVisited) return prev;
        return { ...prev, [nextQ.id]: { ...existing, isVisited: true } };
      });
      if (!responsesMap[nextQ.id]?.isVisited) {
        void persistResponse({ questionId: nextQ.id, isVisited: true });
      }
    },
    [currentIndex, persistResponse, questions, responsesMap]
  );

  const selectOption = useCallback(
    (option: OptionKey) => {
      const qId = currentQuestion.id;
      const delta = pendingTimeRef.current[qId] ?? 0;
      pendingTimeRef.current[qId] = 0;

      setResponsesMap((prev) => ({
        ...prev,
        [qId]: { ...prev[qId], selectedAnswer: option, isVisited: true },
      }));

      void persistResponse({
        questionId: qId,
        selectedAnswer: option,
        isVisited: true,
        timeDeltaSeconds: delta > 0 ? delta : undefined,
      });
    },
    [currentQuestion.id, persistResponse]
  );

  const clearResponse = useCallback(() => {
    const qId = currentQuestion.id;
    setResponsesMap((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], selectedAnswer: null, isVisited: true },
    }));
    void persistResponse({ questionId: qId, selectedAnswer: null, isVisited: true });
  }, [currentQuestion.id, persistResponse]);

  const toggleMark = useCallback(() => {
    const qId = currentQuestion.id;
    const nextMarked = !responsesMap[qId]?.isMarkedForReview;
    setResponsesMap((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], isMarkedForReview: nextMarked, isVisited: true },
    }));
    void persistResponse({ questionId: qId, isMarkedForReview: nextMarked, isVisited: true });
  }, [currentQuestion.id, persistResponse, responsesMap]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen || submittingRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toUpperCase();
      if (key === "A" || key === "1") selectOption("A");
      else if (key === "B" || key === "2") selectOption("B");
      else if (key === "C" || key === "3") selectOption("C");
      else if (key === "D" || key === "4") selectOption("D");
      else if (e.key === "ArrowRight") goToQuestion(currentIndex + 1);
      else if (e.key === "ArrowLeft") goToQuestion(currentIndex - 1);
      else if (key === "M") toggleMark();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmOpen, currentIndex, goToQuestion, selectOption, toggleMark]);

  const counts = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let marked = 0;
    let answeredMarked = 0;
    let notVisited = 0;

    for (const q of questions) {
      const status = getPaletteStatus(responsesMap[q.id]);
      if (status === "answered") answered += 1;
      else if (status === "not_answered") notAnswered += 1;
      else if (status === "marked") marked += 1;
      else if (status === "answered_marked") answeredMarked += 1;
      else notVisited += 1;
    }

    return {
      answered,
      notAnswered,
      marked,
      answeredMarked,
      notVisited,
      totalAnswered: answered + answeredMarked,
      totalMarked: marked + answeredMarked,
    };
  }, [questions, responsesMap]);

  const isLowTime = remainingSeconds <= 300 && remainingSeconds > 60;
  const isCriticalTime = remainingSeconds <= 60;

  const paletteContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Question Palette
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {counts.totalAnswered} / {questions.length} answered
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPaletteOpen(false)}
          className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close palette"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-5 gap-2">
          {questions.map((q, idx) => {
            const status = getPaletteStatus(responsesMap[q.id]);
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goToQuestion(idx)}
                className={cn(
                  "relative flex h-10 w-full items-center justify-center rounded-lg text-xs font-semibold transition border cursor-pointer",
                  status === "not_visited" &&
                    "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400",
                  status === "not_answered" &&
                    "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300",
                  status === "answered" &&
                    "border-emerald-500 bg-emerald-600 text-white",
                  status === "marked" &&
                    "border-purple-500 bg-purple-600 text-white",
                  status === "answered_marked" &&
                    "border-indigo-500 bg-purple-600 text-white",
                  isCurrent && "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900"
                )}
              >
                {q.externalId}
                {status === "answered_marked" && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 border border-white dark:border-slate-900" />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-3.5 w-3.5 rounded bg-emerald-600 shrink-0" />
            <span>Answered ({counts.answered})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3.5 w-3.5 rounded bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 shrink-0" />
            <span>Skipped ({counts.notAnswered})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3.5 w-3.5 rounded bg-purple-600 shrink-0" />
            <span>Marked ({counts.marked})</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="relative h-3.5 w-3.5 rounded bg-purple-600 shrink-0">
              <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span>Ans+Mark ({counts.answeredMarked})</span>
          </div>
          <div className="flex items-center gap-2 col-span-2">
            <span className="h-3.5 w-3.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shrink-0" />
            <span>Not Visited ({counts.notVisited})</span>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 p-4">
        <button
          type="button"
          onClick={() => {
            setPaletteOpen(false);
            setConfirmOpen(true);
          }}
          disabled={submitting}
          className="btn-primary w-full"
        >
          <Send className="h-4 w-4" />
          Submit Test
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Focused exam top bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {mockTest.name}
            </h1>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {mockTest.exam} · Attempt #{attemptNumber}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium"
              title="Autosave status"
            >
              {saveState === "saving" ? (
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving…
                </span>
              ) : saveState === "error" ? (
                <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                  <CloudOff className="h-3.5 w-3.5" />
                  Save failed
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Saved
                </span>
              )}
            </div>

            <div
              data-testid="test-timer"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-1.5 font-mono text-sm font-bold tabular-nums",
                isCriticalTime
                  ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 animate-pulse"
                  : isLowTime
                  ? "border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              )}
            >
              <Clock className="h-4 w-4" />
              {formatDuration(remainingSeconds)}
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="lg:hidden btn-secondary px-2.5 py-1.5 text-xs"
              aria-label="Open question palette"
            >
              <LayoutGrid className="h-4 w-4" />
              <span className="hidden sm:inline">Palette</span>
            </button>

            <div className="hidden sm:block">
              <ThemeToggle />
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={submitting}
              className="btn-primary px-3 py-1.5 text-xs sm:text-sm"
            >
              Submit
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        {/* Main question card */}
        <main className="flex-1 min-w-0 flex flex-col gap-5">
          <div className="surface p-5 sm:p-7 flex-1 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
                  Q{currentQuestion.externalId}
                </span>
                <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {currentQuestion.category}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ({currentIndex + 1} of {questions.length})
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono">
                  Time on Q: {formatDuration(currentResponse.timeSpentSeconds)}
                </span>
                <span className="hidden sm:inline">
                  +{mockTest.marking.correct} / {mockTest.marking.wrong}
                </span>
              </div>
            </div>

            <div className="py-5 text-sm sm:text-base text-slate-900 dark:text-slate-100">
              <CodeText text={currentQuestion.text} />
            </div>

            <div className="space-y-2.5 mt-auto">
              {OPTION_KEYS.map((key) => {
                const selected = currentResponse.selectedAnswer === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectOption(key)}
                    aria-pressed={selected}
                    className={cn(
                      "w-full flex items-start gap-3 rounded-xl border p-3.5 sm:p-4 text-left text-sm transition cursor-pointer",
                      selected
                        ? "border-indigo-600 bg-indigo-50/90 dark:bg-indigo-500/20 text-indigo-950 dark:text-indigo-100 ring-1 ring-indigo-600"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold border transition",
                        selected
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300"
                      )}
                    >
                      {key}
                    </span>
                    <span className="pt-0.5 whitespace-pre-wrap leading-relaxed font-normal">
                      {currentQuestion.options[key]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom controls */}
          <div className="surface p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleMark}
                className={cn(
                  "btn-secondary px-3 py-2 text-xs sm:text-sm",
                  currentResponse.isMarkedForReview &&
                    "border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-500/20 dark:text-purple-200"
                )}
              >
                <Flag className="h-4 w-4" />
                {currentResponse.isMarkedForReview ? "Marked for Review" : "Mark for Review"}
              </button>
              <button
                type="button"
                onClick={clearResponse}
                disabled={!currentResponse.selectedAnswer}
                className="btn-ghost px-3 py-2 text-xs sm:text-sm"
              >
                <Eraser className="h-4 w-4" />
                Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => goToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="btn-secondary px-3 py-2 text-xs sm:text-sm"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goToQuestion(currentIndex + 1)}
                  className="btn-primary px-4 py-2 text-xs sm:text-sm"
                >
                  Save & Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="btn-primary px-4 py-2 text-xs sm:text-sm"
                >
                  Finish & Submit
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <p className="hidden sm:block text-[11px] text-center text-slate-400 dark:text-slate-500">
            Shortcuts: A/B/C/D to answer · ←/→ to navigate · M to mark for review
          </p>
        </main>

        {/* Desktop sticky palette */}
        <aside className="hidden lg:flex w-80 shrink-0">
          <div className="surface w-full h-[calc(100vh-7rem)] sticky top-20 overflow-hidden">
            {paletteContent}
          </div>
        </aside>
      </div>

      {/* Mobile slide-over palette */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setPaletteOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[85vw] bg-white dark:bg-slate-900 shadow-2xl h-full">
            {paletteContent}
          </aside>
        </div>
      )}

      {/* Submit confirmation modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => !submitting && setConfirmOpen(false)}
          />
          <div className="relative z-10 surface w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Submit Test?
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Once submitted, your attempt will be locked and scored immediately.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-3">
                <p className="text-xs text-emerald-700 dark:text-emerald-300">Answered</p>
                <p className="mt-0.5 text-xl font-bold text-emerald-800 dark:text-emerald-200">
                  {counts.totalAnswered}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">Unanswered</p>
                <p className="mt-0.5 text-xl font-bold text-slate-900 dark:text-slate-100">
                  {questions.length - counts.totalAnswered}
                </p>
              </div>
              <div className="rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/70 p-3">
                <p className="text-xs text-purple-700 dark:text-purple-300">Marked for Review</p>
                <p className="mt-0.5 text-xl font-bold text-purple-800 dark:text-purple-200">
                  {counts.totalMarked}
                </p>
              </div>
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-3">
                <p className="text-xs text-amber-700 dark:text-amber-300">Time Remaining</p>
                <p className="mt-0.5 text-xl font-bold font-mono text-amber-800 dark:text-amber-200">
                  {formatDuration(remainingSeconds)}
                </p>
              </div>
            </div>

            {submitError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{submitError}</p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={submitting}
                className="btn-secondary"
              >
                Continue Test
              </button>
              <button
                type="button"
                onClick={() => void submitTest("manual")}
                disabled={submitting}
                className="btn-primary"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
