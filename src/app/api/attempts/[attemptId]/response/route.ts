import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { saveResponseSchema } from "@/lib/validation";

async function handleSave(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = saveResponseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid response payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      status: true,
      mockTestId: true,
      startedAt: true,
      mockTest: { select: { durationMinutes: true } },
    },
  });

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  if (attempt.status !== "IN_PROGRESS") {
    return NextResponse.json({ error: "Attempt is already submitted." }, { status: 409 });
  }

  const { questionId, selectedAnswer, isMarkedForReview, isVisited, timeDeltaSeconds } =
    parsed.data;

  const question = await prisma.question.findFirst({
    where: { id: questionId, mockTestId: attempt.mockTestId },
    select: { id: true },
  });

  if (!question) {
    return NextResponse.json({ error: "Question not found in this mock test." }, { status: 404 });
  }

  const now = new Date();
  const updateData: Record<string, unknown> = {};
  if (selectedAnswer !== undefined) updateData.selectedAnswer = selectedAnswer;
  if (isMarkedForReview !== undefined) updateData.isMarkedForReview = isMarkedForReview;
  if (isVisited !== undefined) updateData.isVisited = isVisited;
  if (timeDeltaSeconds && timeDeltaSeconds > 0) {
    updateData.timeSpentSeconds = { increment: timeDeltaSeconds };
  }

  const saved = await prisma.$transaction(async (tx) => {
    const resp = await tx.attemptResponse.upsert({
      where: {
        attemptId_questionId: { attemptId, questionId },
      },
      create: {
        attemptId,
        questionId,
        selectedAnswer: selectedAnswer ?? null,
        isMarkedForReview: isMarkedForReview ?? false,
        isVisited: isVisited ?? true,
        timeSpentSeconds: timeDeltaSeconds ?? 0,
      },
      update: updateData,
      select: {
        questionId: true,
        selectedAnswer: true,
        isMarkedForReview: true,
        isVisited: true,
        timeSpentSeconds: true,
      },
    });

    await tx.attempt.update({
      where: { id: attemptId },
      data: { lastSavedAt: now },
    });

    return resp;
  });

  return NextResponse.json({
    ok: true,
    savedAt: now.toISOString(),
    response: saved,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  return handleSave(request, context);
}

// Also accept POST so navigator.sendBeacon works cleanly on tab close / hide
export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  return handleSave(request, context);
}
