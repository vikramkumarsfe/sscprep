import {
  StudyPlanClient,
  type StudyAttemptOption,
  type StudyPlanDTO,
} from "@/components/study-plan-client";
import { analyzeAttempt } from "@/lib/analysis";
import { prisma } from "@/lib/db";
import { getLlmStatus } from "@/lib/llm";

export const dynamic = "force-dynamic";

export default async function StudyPlanPage(context: {
  searchParams: Promise<{ attemptId?: string }>;
}) {
  const sp = await context.searchParams;

  const [completedAttempts, savedPlans] = await Promise.all([
    prisma.attempt.findMany({
      where: { status: { in: ["SUBMITTED", "IMPORTED"] } },
      orderBy: [{ finishedAt: "desc" }, { attemptNumber: "desc" }],
      include: {
        mockTest: {
          include: {
            questions: { orderBy: { externalId: "asc" } },
          },
        },
        responses: true,
      },
    }),
    prisma.studyPlan.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        items: { orderBy: { order: "asc" } },
      },
    }),
  ]);

  const attemptOptions: StudyAttemptOption[] = completedAttempts.map((att) => {
    const summary = analyzeAttempt(
      att.mockTest.questions,
      att.responses,
      {
        correct: att.mockTest.correctMark,
        wrong: att.mockTest.wrongMark,
        unattempted: att.mockTest.unattemptedMark,
      },
      att.totalTimeSeconds
    );
    return {
      id: att.id,
      mockTestId: att.mockTestId,
      mockName: att.mockTest.name,
      exam: att.mockTest.exam,
      attemptNumber: att.attemptNumber,
      date: (att.finishedAt ?? att.startedAt).toISOString(),
      weakTopics: summary.weakTopics.map((wt) => ({
        key: wt.key,
        label: wt.label,
        category: wt.category ?? "General",
        reasons: wt.reasons,
        questionIds: wt.weakQuestionExternalIds,
      })),
    };
  });

  const planDTOs: StudyPlanDTO[] = savedPlans.map((p) => ({
    id: p.id,
    mockTestId: p.mockTestId,
    attemptId: p.attemptId,
    title: p.title,
    provider: p.provider,
    model: p.model,
    createdAt: p.createdAt.toISOString(),
    items: p.items.map((it) => ({
      id: it.id,
      order: it.order,
      topic: it.topic,
      category: it.category,
      priority: it.priority,
      whyWeak: it.whyWeak,
      questionIds: JSON.parse(it.questionIdsJson) as number[],
      whatToRead: it.whatToRead,
      practiceGoal: it.practiceGoal,
      isCompleted: it.isCompleted,
    })),
  }));

  const llmStatus = getLlmStatus();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Study Plan
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Prioritised study order grounded in your deterministic weak-topic metrics.
        </p>
      </div>

      <StudyPlanClient
        attempts={attemptOptions}
        initialPlans={planDTOs}
        initialAttemptId={sp.attemptId}
        llmStatus={llmStatus}
      />
    </div>
  );
}
