import { notFound, redirect } from "next/navigation";
import { TestRunner } from "@/components/test-runner";
import { prisma } from "@/lib/db";
import { parseOptions } from "@/lib/utils";
import type { OptionKey } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function TestAttemptPage(context: {
  params: Promise<{ testId: string; attemptId: string }>;
}) {
  const { testId, attemptId } = await context.params;

  // EXPLICIT ALLOWLIST: NEVER select correctAnswer or explanation here
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      mockTestId: true,
      attemptNumber: true,
      status: true,
      startedAt: true,
      mockTest: {
        select: {
          id: true,
          name: true,
          exam: true,
          durationMinutes: true,
          correctMark: true,
          wrongMark: true,
          unattemptedMark: true,
          questions: {
            orderBy: { externalId: "asc" },
            select: {
              id: true,
              externalId: true,
              text: true,
              optionsJson: true,
              category: true,
              topic: true,
            },
          },
        },
      },
      responses: {
        select: {
          questionId: true,
          selectedAnswer: true,
          isMarkedForReview: true,
          isVisited: true,
          timeSpentSeconds: true,
        },
      },
    },
  });

  if (!attempt || attempt.mockTestId !== testId) {
    notFound();
  }

  if (attempt.status !== "IN_PROGRESS") {
    redirect(`/attempts/${attempt.id}/result`);
  }

  const totalAllowedSeconds = attempt.mockTest.durationMinutes * 60;
  const elapsedServerSeconds = Math.max(
    0,
    Math.floor((Date.now() - attempt.startedAt.getTime()) / 1000)
  );
  const remainingSeconds = Math.max(0, totalAllowedSeconds - elapsedServerSeconds);

  // Server-side auto-submit if timer already expired while user was away
  if (remainingSeconds <= 0) {
    await prisma.attempt.update({
      where: { id: attempt.id },
      data: {
        status: "SUBMITTED",
        finishedAt: new Date(),
        lastSavedAt: new Date(),
        totalTimeSeconds: totalAllowedSeconds,
      },
    });
    redirect(`/attempts/${attempt.id}/result`);
  }

  return (
    <TestRunner
      attemptId={attempt.id}
      attemptNumber={attempt.attemptNumber}
      mockTest={{
        id: attempt.mockTest.id,
        name: attempt.mockTest.name,
        exam: attempt.mockTest.exam,
        durationMinutes: attempt.mockTest.durationMinutes,
        marking: {
          correct: attempt.mockTest.correctMark,
          wrong: attempt.mockTest.wrongMark,
          unattempted: attempt.mockTest.unattemptedMark,
        },
      }}
      initialRemainingSeconds={remainingSeconds}
      questions={attempt.mockTest.questions.map((q) => ({
        id: q.id,
        externalId: q.externalId,
        text: q.text,
        options: parseOptions(q.optionsJson),
        category: q.category,
        topic: q.topic,
      }))}
      initialResponses={attempt.responses.map((r) => ({
        questionId: r.questionId,
        selectedAnswer: (r.selectedAnswer as OptionKey | null) ?? null,
        isMarkedForReview: r.isMarkedForReview,
        isVisited: r.isVisited,
        timeSpentSeconds: r.timeSpentSeconds,
      }))}
    />
  );
}
