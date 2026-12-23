import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseOptions } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;

  // EXPLICIT ALLOWLIST: never select correctAnswer or explanation while IN_PROGRESS
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      attemptNumber: true,
      status: true,
      startedAt: true,
      finishedAt: true,
      lastSavedAt: true,
      totalTimeSeconds: true,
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

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  const totalAllowedSeconds = attempt.mockTest.durationMinutes * 60;
  const elapsedServerSeconds = Math.max(
    0,
    Math.floor((Date.now() - attempt.startedAt.getTime()) / 1000)
  );
  const remainingSeconds =
    attempt.status === "IN_PROGRESS"
      ? Math.max(0, totalAllowedSeconds - elapsedServerSeconds)
      : 0;

  return NextResponse.json({
    attempt: {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      finishedAt: attempt.finishedAt?.toISOString() ?? null,
      lastSavedAt: attempt.lastSavedAt.toISOString(),
      remainingSeconds,
      serverNow: new Date().toISOString(),
    },
    mockTest: {
      id: attempt.mockTest.id,
      name: attempt.mockTest.name,
      exam: attempt.mockTest.exam,
      durationMinutes: attempt.mockTest.durationMinutes,
      marking: {
        correct: attempt.mockTest.correctMark,
        wrong: attempt.mockTest.wrongMark,
        unattempted: attempt.mockTest.unattemptedMark,
      },
    },
    questions: attempt.mockTest.questions.map((q) => ({
      id: q.id,
      externalId: q.externalId,
      text: q.text,
      options: parseOptions(q.optionsJson),
      category: q.category,
      topic: q.topic,
    })),
    responses: attempt.responses,
  });
}
