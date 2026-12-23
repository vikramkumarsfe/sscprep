import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { callLlmJson, llmErrorToResponse } from "@/lib/llm";
import { parseOptions } from "@/lib/utils";

const bodySchema = z.object({
  mockTestId: z.string().min(1),
});

const tagResponseSchema = z.object({
  tags: z.array(
    z.object({
      id: z.number().int().positive(),
      topic: z.string().trim().min(1).max(60),
    })
  ),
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
    return NextResponse.json({ error: "mockTestId is required." }, { status: 400 });
  }

  const mock = await prisma.mockTest.findUnique({
    where: { id: parsed.data.mockTestId },
    include: {
      questions: { orderBy: { externalId: "asc" } },
    },
  });

  if (!mock) {
    return NextResponse.json({ error: "Mock test not found." }, { status: 404 });
  }

  // Only tag questions that currently have NO topic — ensures it runs once per question
  const untagged = mock.questions.filter((q) => !q.topic || q.topic.trim().length === 0);
  if (untagged.length === 0) {
    return NextResponse.json({
      ok: true,
      taggedCount: 0,
      alreadyComplete: true,
      message: "All questions already have topics.",
    });
  }

  const allowedExternalIds = new Map(untagged.map((q) => [q.externalId, q.id]));
  const updated: Array<{ id: number; topic: string }> = [];

  try {
    const batchSize = 25;
    for (let i = 0; i < untagged.length; i += batchSize) {
      const batch = untagged.slice(i, i + batchSize);
      const compactQuestions = batch.map((q) => ({
        id: q.externalId,
        category: q.category,
        question: q.text.slice(0, 600),
        options: parseOptions(q.optionsJson),
      }));

      const { data } = await callLlmJson({
        system:
          "You are an expert Computer Science & IT exam syllabus classifier (e.g., SSC IMD Paper 2, GATE CS). Assign one concise, standardized sub-topic name (2-4 words max, like 'Paging', 'Subnetting', 'Normalization', 'Mutable Defaults', 'Pointers & Arrays') to every question.",
        prompt: `Assign a concise topic to each question below.
Return JSON in this exact shape:
{ "tags": [ { "id": 1, "topic": "Paging" } ] }

Questions:
${JSON.stringify(compactQuestions, null, 2)}`,
        schema: tagResponseSchema,
      });

      const txUpdates = [];
      for (const tag of data.tags) {
        const dbId = allowedExternalIds.get(tag.id);
        if (!dbId) continue;
        txUpdates.push(
          prisma.question.update({
            where: { id: dbId },
            data: { topic: tag.topic, topicSource: "llm" },
          })
        );
        updated.push({ id: tag.id, topic: tag.topic });
        allowedExternalIds.delete(tag.id);
      }

      if (txUpdates.length > 0) {
        await prisma.$transaction(txUpdates);
      }
    }

    return NextResponse.json({
      ok: true,
      taggedCount: updated.length,
      tags: updated,
    });
  } catch (err) {
    const mapped = llmErrorToResponse(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
