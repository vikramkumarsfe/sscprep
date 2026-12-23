import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeAttempt } from "@/lib/analysis";
import { prisma } from "@/lib/db";
import { callLlmJson, llmErrorToResponse } from "@/lib/llm";

const bodySchema = z.object({
  attemptId: z.string().min(1),
});

const studyPlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  items: z
    .array(
      z.object({
        order: z.number().int().positive(),
        topic: z.string().trim().min(1).max(80),
        category: z.string().trim().min(1).max(80),
        priority: z.enum(["high", "medium", "low"]),
        whyWeak: z.string().trim().min(1).max(500),
        questionIds: z.array(z.number().int().positive()),
        whatToRead: z.string().trim().min(1).max(600),
        practiceGoal: z.string().trim().min(1).max(400),
      })
    )
    .min(1)
    .max(15),
});

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "attemptId is required." }, { status: 400 });
  }

  const attempt = await prisma.attempt.findUnique({
    where: { id: parsed.data.attemptId },
    include: {
      mockTest: {
        include: {
          questions: { orderBy: { externalId: "asc" } },
        },
      },
      responses: true,
    },
  });

  if (!attempt || attempt.status === "IN_PROGRESS") {
    return NextResponse.json(
      { error: "Completed attempt not found." },
      { status: 404 }
    );
  }

  const marking = {
    correct: attempt.mockTest.correctMark,
    wrong: attempt.mockTest.wrongMark,
    unattempted: attempt.mockTest.unattemptedMark,
  };

  const summary = analyzeAttempt(
    attempt.mockTest.questions,
    attempt.responses,
    marking,
    attempt.totalTimeSeconds
  );

  // Use deterministic weak topics; if none triggered the >=3 rule, include needs_work or missed topics
  const targetRows =
    summary.weakTopics.length > 0
      ? summary.weakTopics
      : summary.topicBreakdown.filter((t) => t.wrong > 0 || t.skipped > 0).slice(0, 6);

  if (targetRows.length === 0) {
    return NextResponse.json(
      { error: "No wrong or skipped questions found in this attempt — nothing weak to plan!" },
      { status: 400 }
    );
  }

  const validExternalIds = new Set(attempt.mockTest.questions.map((q) => q.externalId));
  const payloadStats = targetRows.map((row) => ({
    topic: row.label,
    category: row.category ?? "General",
    status: row.status,
    reasons: row.reasons,
    totalQuestions: row.total,
    correct: row.correct,
    wrong: row.wrong,
    skipped: row.skipped,
    accuracyPercent: row.accuracy,
    skipRatePercent: row.skipRate,
    wrongOrSkippedQuestionIds: row.weakQuestionExternalIds,
  }));

  try {
    const { data, provider, model } = await callLlmJson({
      system:
        "You are an experienced competitive exam mentor for SSC IMD Paper 2 (CS & IT). Using ONLY the pre-calculated deterministic topic statistics provided, create a practical, prioritised study plan. Do NOT recalculate scores or invent question IDs.",
      prompt: `Create an ordered study plan for "${attempt.mockTest.name}" (Attempt #${attempt.attemptNumber}).
Return JSON in this exact shape:
{
  "title": "Short plan title",
  "items": [
    {
      "order": 1,
      "topic": "Subnetting",
      "category": "Computer Networks",
      "priority": "high",
      "whyWeak": "Cite the exact stats and question IDs (e.g. Q8, Q9 wrong; Q10 skipped)",
      "questionIds": [8, 9, 10],
      "whatToRead": "Specific sub-concepts, formulas, or book chapters to revise",
      "practiceGoal": "Concrete measurable practice target (e.g. solve 20 CIDR drills in 30 min with >=85% accuracy)"
    }
  ]
}

Deterministic topic stats:
${JSON.stringify(payloadStats, null, 2)}`,
      schema: studyPlanSchema,
    });

    const createdPlan = await prisma.studyPlan.create({
      data: {
        mockTestId: attempt.mockTestId,
        attemptId: attempt.id,
        title: data.title,
        provider,
        model,
        items: {
          create: data.items
            .sort((a, b) => a.order - b.order)
            .map((item, idx) => ({
              order: idx + 1,
              topic: item.topic,
              category: item.category,
              priority: item.priority,
              whyWeak: item.whyWeak,
              // Ground questionIds against real DB IDs only
              questionIdsJson: JSON.stringify(
                Array.from(new Set(item.questionIds.filter((id) => validExternalIds.has(id))))
              ),
              whatToRead: item.whatToRead,
              practiceGoal: item.practiceGoal,
              isCompleted: false,
            })),
        },
      },
      include: {
        items: { orderBy: { order: "asc" } },
      },
    });

    return NextResponse.json(
      {
        ok: true,
        plan: {
          id: createdPlan.id,
          mockTestId: createdPlan.mockTestId,
          attemptId: createdPlan.attemptId,
          title: createdPlan.title,
          provider: createdPlan.provider,
          model: createdPlan.model,
          createdAt: createdPlan.createdAt.toISOString(),
          items: createdPlan.items.map((it) => ({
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
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const mapped = llmErrorToResponse(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
