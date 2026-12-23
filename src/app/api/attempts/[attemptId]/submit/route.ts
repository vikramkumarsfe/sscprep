import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  let lastQuestionId: string | undefined;
  let lastTimeDeltaSeconds = 0;

  try {
    const body = (await request.json()) as {
      lastQuestionId?: string;
      lastTimeDeltaSeconds?: number;
    };
    if (typeof body?.lastQuestionId === "string") lastQuestionId = body.lastQuestionId;
    if (
      typeof body?.lastTimeDeltaSeconds === "number" &&
      Number.isInteger(body.lastTimeDeltaSeconds) &&
      body.lastTimeDeltaSeconds > 0 &&
      body.lastTimeDeltaSeconds <= 3600
    ) {
      lastTimeDeltaSeconds = body.lastTimeDeltaSeconds;
    }
  } catch {
    // optional body
  }

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      mockTest: { select: { durationMinutes: true } },
    },
  });

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  if (attempt.status !== "IN_PROGRESS") {
    return NextResponse.json({
      ok: true,
      alreadySubmitted: true,
      attemptId: attempt.id,
      status: attempt.status,
    });
  }

  const now = new Date();
  const maxSeconds = attempt.mockTest.durationMinutes * 60;
  const elapsedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1000)
  );
  const finalTotalSeconds = Math.min(elapsedSeconds, maxSeconds);

  await prisma.$transaction(async (tx) => {
    if (lastQuestionId && lastTimeDeltaSeconds > 0) {
      await tx.attemptResponse.updateMany({
        where: { attemptId, questionId: lastQuestionId },
        data: { timeSpentSeconds: { increment: lastTimeDeltaSeconds } },
      });
    }

    await tx.attempt.update({
      where: { id: attemptId },
      data: {
        status: "SUBMITTED",
        finishedAt: now,
        lastSavedAt: now,
        totalTimeSeconds: finalTotalSeconds,
      },
    });
  });

  return NextResponse.json({
    ok: true,
    attemptId,
    status: "SUBMITTED",
    totalTimeSeconds: finalTotalSeconds,
  });
}
