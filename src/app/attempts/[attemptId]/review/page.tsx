import { ArrowLeft, BarChart3, BookOpen, Info } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ReviewClient,
  type LlmExplanationData,
  type ReviewFilter,
  type ReviewQuestionItem,
} from "@/components/review-client";
import { prisma } from "@/lib/db";
import { getLlmStatus } from "@/lib/llm";
import { parseOptions } from "@/lib/utils";
import type { OptionKey } from "@/lib/validation";

export const dynamic = "force-dynamic";

const VALID_FILTERS: ReviewFilter[] = [
  "all",
  "wrong",
  "skipped",
  "marked",
  "correct",
  "mismatch",
];

export default async function ReviewPage(context: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ filter?: string; category?: string; topic?: string }>;
}) {
  const { attemptId } = await context.params;
  const sp = await context.searchParams;

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      mockTest: {
        include: {
          questions: { orderBy: { externalId: "asc" } },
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

  const responseMap = new Map(attempt.responses.map((r) => [r.questionId, r]));

  const items: ReviewQuestionItem[] = attempt.mockTest.questions.map((q) => {
    const r = responseMap.get(q.id);
    let llmExplanation: LlmExplanationData | null = null;
    if (q.llmExplanationJson) {
      try {
        llmExplanation = JSON.parse(q.llmExplanationJson) as LlmExplanationData;
      } catch {
        llmExplanation = null;
      }
    }

    return {
      id: q.id,
      externalId: q.externalId,
      text: q.text,
      options: parseOptions(q.optionsJson),
      correctAnswer: q.correctAnswer as OptionKey,
      selectedAnswer: (r?.selectedAnswer as OptionKey | null) ?? null,
      isMarkedForReview: Boolean(r?.isMarkedForReview),
      timeSpentSeconds: r?.timeSpentSeconds ?? 0,
      category: q.category,
      topic: q.topic,
      topicSource: q.topicSource,
      explanation: q.explanation,
      llmExplanation,
      verifiedStatus:
        (q.verifiedStatus as "match" | "mismatch" | "uncertain" | null) ?? null,
      verifiedAnswer: (q.verifiedAnswer as OptionKey | null) ?? null,
      verifiedConfidence: q.verifiedConfidence,
      verifiedReasoning: q.verifiedReasoning,
    };
  });

  const initialFilter: ReviewFilter =
    sp.filter && VALID_FILTERS.includes(sp.filter as ReviewFilter)
      ? (sp.filter as ReviewFilter)
      : "all";
  const llmStatus = getLlmStatus();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={`/attempts/${attempt.id}/result`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Result
          </Link>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Review: {attempt.mockTest.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Attempt #{attempt.attemptNumber} · {attempt.mockTest.exam}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={`/attempts/${attempt.id}/result`} className="btn-secondary">
            <BarChart3 className="h-4 w-4" />
            Analysis
          </Link>
          <Link href={`/study-plan?attemptId=${attempt.id}`} className="btn-secondary">
            <BookOpen className="h-4 w-4" />
            Study Plan
          </Link>
        </div>
      </div>

      {!llmStatus.configured && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <Info className="h-4 w-4 shrink-0 text-slate-400" />
          <span>
            AI explain & verify buttons are ready — add <code className="font-mono">LLM_API_KEY</code> in <code className="font-mono">.env</code> ({llmStatus.provider} / {llmStatus.model}) to activate them. Review and filtering work without a key.
          </span>
        </div>
      )}

      <ReviewClient
        attemptId={attempt.id}
        items={items}
        initialFilter={initialFilter}
        initialCategory={sp.category || "ALL"}
        initialTopic={sp.topic || "ALL"}
        enableLlmActions
      />
    </div>
  );
}
