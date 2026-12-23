import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const mocks = await prisma.mockTest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { questions: true, attempts: true },
      },
      questions: {
        select: { topic: true },
      },
      attempts: {
        orderBy: { attemptNumber: "desc" },
        select: {
          id: true,
          attemptNumber: true,
          status: true,
          startedAt: true,
          finishedAt: true,
          isImported: true,
        },
      },
    },
  });

  const data = mocks.map((m) => ({
    id: m.id,
    name: m.name,
    exam: m.exam,
    durationMinutes: m.durationMinutes,
    marking: {
      correct: m.correctMark,
      wrong: m.wrongMark,
      unattempted: m.unattemptedMark,
    },
    questionCount: m._count.questions,
    untaggedCount: m.questions.filter((q) => !q.topic).length,
    attemptCount: m._count.attempts,
    latestAttempt: m.attempts[0] ?? null,
    inProgressAttempt: m.attempts.find((a) => a.status === "IN_PROGRESS") ?? null,
    createdAt: m.createdAt,
  }));

  return NextResponse.json({ mocks: data });
}
