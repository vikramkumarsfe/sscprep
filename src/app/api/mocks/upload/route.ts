import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validateMockUploadJson, type ValidationIssue } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        errors: [
          {
            field: "json",
            message: "Invalid JSON syntax. Please check commas, quotes, and escaping (for example \\n inside code strings).",
          },
        ] satisfies ValidationIssue[],
      },
      { status: 400 }
    );
  }

  const envelope =
    body && typeof body === "object" && !Array.isArray(body) && "payload" in body
      ? (body as { payload: unknown; targetMockTestId?: string | null; mode?: "auto" | "new" | "attach" })
      : { payload: body, targetMockTestId: null, mode: "auto" as const };

  const validation = validateMockUploadJson(envelope.payload);
  if (!validation.ok) {
    return NextResponse.json({ errors: validation.errors }, { status: 400 });
  }

  const data = validation.data;
  const mode = envelope.mode ?? "auto";

  try {
    let targetMock = null as {
      id: string;
      name: string;
      exam: string;
      questions: Array<{ id: string; externalId: number }>;
      attempts: Array<{ attemptNumber: number }>;
    } | null;

    if (data.isPastAttempt && mode !== "new") {
      if (envelope.targetMockTestId) {
        targetMock = await prisma.mockTest.findUnique({
          where: { id: envelope.targetMockTestId },
          include: {
            questions: { select: { id: true, externalId: true } },
            attempts: { select: { attemptNumber: true }, orderBy: { attemptNumber: "desc" } },
          },
        });
        if (!targetMock) {
          return NextResponse.json(
            {
              errors: [
                {
                  field: "targetMockTestId",
                  message: "Selected existing mock test was not found.",
                },
              ] satisfies ValidationIssue[],
            },
            { status: 404 }
          );
        }
      } else if (mode === "auto") {
        targetMock = await prisma.mockTest.findFirst({
          where: { name: data.name, exam: data.exam },
          include: {
            questions: { select: { id: true, externalId: true } },
            attempts: { select: { attemptNumber: true }, orderBy: { attemptNumber: "desc" } },
          },
        });
      }
    }

    if (targetMock && data.isPastAttempt) {
      const existingIds = new Set(targetMock.questions.map((q) => q.externalId));
      const mismatchErrors: ValidationIssue[] = [];

      for (const q of data.questions) {
        if (!existingIds.has(q.externalId)) {
          mismatchErrors.push({
            questionId: q.externalId,
            field: "questions",
            message: `Question ${q.externalId} does not exist in "${targetMock.name}". Choose "Create new mock test" or fix the question id.`,
          });
        }
      }

      if (mismatchErrors.length > 0) {
        return NextResponse.json({ errors: mismatchErrors }, { status: 400 });
      }

      const usedNumbers = new Set(targetMock.attempts.map((a) => a.attemptNumber));
      const maxNum = targetMock.attempts[0]?.attemptNumber ?? 0;
      const attemptNumber = data.attemptNumber ?? maxNum + 1;

      if (usedNumbers.has(attemptNumber)) {
        return NextResponse.json(
          {
            errors: [
              {
                field: "attemptNumber",
                message: `Attempt #${attemptNumber} already exists for "${targetMock.name}". Remove or increment "attemptNumber".`,
              },
            ] satisfies ValidationIssue[],
          },
          { status: 409 }
        );
      }

      const externalToDbId = new Map(targetMock.questions.map((q) => [q.externalId, q.id]));
      const finishedAt = data.finishedAt ?? new Date();

      const attempt = await prisma.$transaction(async (tx) => {
        const created = await tx.attempt.create({
          data: {
            mockTestId: targetMock.id,
            attemptNumber,
            status: "IMPORTED",
            startedAt: finishedAt,
            finishedAt,
            lastSavedAt: finishedAt,
            totalTimeSeconds: 0,
            isImported: true,
          },
        });

        await tx.attemptResponse.createMany({
          data: targetMock.questions.map((q) => {
            const selected = data.answers[q.externalId] ?? null;
            return {
              attemptId: created.id,
              questionId: q.id,
              selectedAnswer: selected,
              isMarkedForReview: false,
              isVisited: selected !== null,
              timeSpentSeconds: 0,
            };
          }),
        });

        // Also backfill any missing topic/explanation from the imported file if DB has none
        for (const q of data.questions) {
          const dbId = externalToDbId.get(q.externalId);
          if (!dbId) continue;
          if (q.topic || q.explanation) {
            const current = await tx.question.findUnique({
              where: { id: dbId },
              select: { topic: true, explanation: true },
            });
            if (current && ((!current.topic && q.topic) || (!current.explanation && q.explanation))) {
              await tx.question.update({
                where: { id: dbId },
                data: {
                  ...(!current.topic && q.topic ? { topic: q.topic, topicSource: "upload" } : {}),
                  ...(!current.explanation && q.explanation ? { explanation: q.explanation } : {}),
                },
              });
            }
          }
        }

        return created;
      });

      return NextResponse.json(
        {
          ok: true,
          action: "attached_attempt",
          mockTestId: targetMock.id,
          mockTestName: targetMock.name,
          attemptId: attempt.id,
          attemptNumber: attempt.attemptNumber,
          questionCount: targetMock.questions.length,
        },
        { status: 201 }
      );
    }

    // Create a new mock test (and optional imported past attempt)
    const result = await prisma.$transaction(async (tx) => {
      const mock = await tx.mockTest.create({
        data: {
          name: data.name,
          exam: data.exam,
          durationMinutes: data.durationMinutes,
          correctMark: data.marking.correct,
          wrongMark: data.marking.wrong,
          unattemptedMark: data.marking.unattempted,
          questions: {
            create: data.questions.map((q) => ({
              externalId: q.externalId,
              text: q.text,
              optionsJson: JSON.stringify(q.options),
              correctAnswer: q.correctAnswer,
              category: q.category,
              topic: q.topic,
              topicSource: q.topic ? "upload" : null,
              explanation: q.explanation,
            })),
          },
        },
        include: {
          questions: { select: { id: true, externalId: true } },
        },
      });

      let attempt: { id: string; attemptNumber: number } | null = null;
      if (data.isPastAttempt) {
        const finishedAt = data.finishedAt ?? new Date();
        attempt = await tx.attempt.create({
          data: {
            mockTestId: mock.id,
            attemptNumber: data.attemptNumber ?? 1,
            status: "IMPORTED",
            startedAt: finishedAt,
            finishedAt,
            lastSavedAt: finishedAt,
            totalTimeSeconds: 0,
            isImported: true,
          },
          select: { id: true, attemptNumber: true },
        });

        await tx.attemptResponse.createMany({
          data: mock.questions.map((q) => {
            const selected = data.answers[q.externalId] ?? null;
            return {
              attemptId: attempt!.id,
              questionId: q.id,
              selectedAnswer: selected,
              isMarkedForReview: false,
              isVisited: selected !== null,
              timeSpentSeconds: 0,
            };
          }),
        });
      }

      return { mock, attempt };
    });

    return NextResponse.json(
      {
        ok: true,
        action: result.attempt ? "created_with_attempt" : "created_mock",
        mockTestId: result.mock.id,
        mockTestName: result.mock.name,
        attemptId: result.attempt?.id ?? null,
        attemptNumber: result.attempt?.attemptNumber ?? null,
        questionCount: data.questions.length,
        untaggedCount: data.questions.filter((q) => !q.topic).length,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Upload mock error:", err);
    return NextResponse.json(
      {
        errors: [
          {
            field: "server",
            message: "Failed to save mock test to the database. Please try again.",
          },
        ] satisfies ValidationIssue[],
      },
      { status: 500 }
    );
  }
}
