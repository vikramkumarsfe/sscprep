import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ testId: string }> }
) {
  const { testId } = await context.params;
  let forceNew = false;
  try {
    const body = (await request.json()) as { forceNew?: boolean };
    forceNew = Boolean(body?.forceNew);
  } catch {
    // empty body is fine
  }

  const mock = await prisma.mockTest.findUnique({
    where: { id: testId },
    include: {
      questions: { select: { id: true }, orderBy: { externalId: "asc" } },
      attempts: {
        orderBy: { attemptNumber: "desc" },
        select: { id: true, attemptNumber: true, status: true },
      },
    },
  });

  if (!mock) {
    return NextResponse.json({ error: "Mock test not found." }, { status: 404 });
  }

  if (mock.questions.length === 0) {
    return NextResponse.json({ error: "This mock test has no questions." }, { status: 400 });
  }

  if (!forceNew) {
    const active = mock.attempts.find((a) => a.status === "IN_PROGRESS");
    if (active) {
      return NextResponse.json({
        ok: true,
        resumed: true,
        mockTestId: mock.id,
        attemptId: active.id,
        attemptNumber: active.attemptNumber,
      });
    }
  }

  const nextNumber = (mock.attempts[0]?.attemptNumber ?? 0) + 1;
  const now = new Date();

  const created = await prisma.$transaction(async (tx) => {
    const attempt = await tx.attempt.create({
      data: {
        mockTestId: mock.id,
        attemptNumber: nextNumber,
        status: "IN_PROGRESS",
        startedAt: now,
        lastSavedAt: now,
        totalTimeSeconds: 0,
        isImported: false,
      },
      select: { id: true, attemptNumber: true },
    });

    await tx.attemptResponse.createMany({
      data: mock.questions.map((q, idx) => ({
        attemptId: attempt.id,
        questionId: q.id,
        selectedAnswer: null,
        isMarkedForReview: false,
        isVisited: idx === 0,
        timeSpentSeconds: 0,
      })),
    });

    return attempt;
  });

  return NextResponse.json(
    {
      ok: true,
      resumed: false,
      mockTestId: mock.id,
      attemptId: created.id,
      attemptNumber: created.attemptNumber,
    },
    { status: 201 }
  );
}
