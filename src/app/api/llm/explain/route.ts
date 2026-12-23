import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { callLlmJson, llmErrorToResponse } from "@/lib/llm";
import { parseOptions } from "@/lib/utils";

const bodySchema = z.object({
  questionId: z.string().min(1),
  attemptId: z.string().min(1).optional(),
  forceRefresh: z.boolean().optional(),
});

const explainSchema = z.object({
  summary: z.string().trim().min(1),
  whyYourAnswerIsWrong: z.string().trim(),
  stepByStep: z.array(z.string().trim().min(1)).min(1).max(8),
  keyTakeaway: z.string().trim().min(1),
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
    return NextResponse.json({ error: "questionId is required." }, { status: 400 });
  }

  const question = await prisma.question.findUnique({
    where: { id: parsed.data.questionId },
    select: {
      id: true,
      externalId: true,
      text: true,
      optionsJson: true,
      correctAnswer: true,
      category: true,
      topic: true,
      llmExplanationJson: true,
    },
  });

  if (!question) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }

  // Return cached explanation if present
  if (question.llmExplanationJson && !parsed.data.forceRefresh) {
    try {
      return NextResponse.json({
        ok: true,
        cached: true,
        explanation: JSON.parse(question.llmExplanationJson),
      });
    } catch {
      // fall through and regenerate
    }
  }

  let selectedAnswer: string | null = null;
  if (parsed.data.attemptId) {
    const resp = await prisma.attemptResponse.findUnique({
      where: {
        attemptId_questionId: {
          attemptId: parsed.data.attemptId,
          questionId: question.id,
        },
      },
      select: { selectedAnswer: true },
    });
    selectedAnswer = resp?.selectedAnswer ?? null;
  }

  const options = parseOptions(question.optionsJson);

  try {
    const { data } = await callLlmJson({
      system:
        "You are a clear, concise Computer Science & IT tutor helping a student prepare for competitive exams like SSC IMD Paper 2. Explain mistakes intuitively without fluff.",
      prompt: `Explain this question and return JSON in this exact shape:
{
  "summary": "1-2 sentence direct answer",
  "whyYourAnswerIsWrong": "brief explanation of the misconception (or empty string if skipped)",
  "stepByStep": ["step 1", "step 2"],
  "keyTakeaway": "one memorable rule or formula"
}

Subject: ${question.category}${question.topic ? ` / ${question.topic}` : ""}
Question:
${question.text}

Options:
A: ${options.A}
B: ${options.B}
C: ${options.C}
D: ${options.D}

Correct Answer Key: ${question.correctAnswer}
Student Selected: ${selectedAnswer ?? "Skipped"}`,
      schema: explainSchema,
    });

    await prisma.question.update({
      where: { id: question.id },
      data: { llmExplanationJson: JSON.stringify(data) },
    });

    return NextResponse.json({
      ok: true,
      cached: false,
      explanation: data,
    });
  } catch (err) {
    const mapped = llmErrorToResponse(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
