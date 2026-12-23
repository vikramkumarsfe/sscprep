import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { callLlmJson, llmErrorToResponse } from "@/lib/llm";
import { parseOptions } from "@/lib/utils";

const bodySchema = z.object({
  questionId: z.string().min(1),
});

const verifySchema = z.object({
  solved_answer: z.enum(["A", "B", "C", "D"]),
  confidence: z.enum(["high", "medium", "low"]),
  reasoning: z.string().trim().min(1).max(2000),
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
    },
  });

  if (!question) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }

  const options = parseOptions(question.optionsJson);

  try {
    // BLIND SOLVE: deliberately NEVER pass question.correctAnswer in the prompt
    const { data } = await callLlmJson({
      system:
        "You are an expert Computer Science & IT problem solver. Solve the multiple-choice question carefully from first principles. You are not given any answer key.",
      prompt: `Solve this question and return JSON in this exact shape:
{ "solved_answer": "A" | "B" | "C" | "D", "confidence": "high" | "medium" | "low", "reasoning": "concise derivation" }

Category: ${question.category}
Question:
${question.text}

Options:
A: ${options.A}
B: ${options.B}
C: ${options.C}
D: ${options.D}`,
      schema: verifySchema,
    });

    const isMatch = data.solved_answer === question.correctAnswer;
    const status = isMatch ? "match" : "mismatch";

    // NEVER overwrite question.correctAnswer — only persist the verification flag for user review
    await prisma.question.update({
      where: { id: question.id },
      data: {
        verifiedStatus: status,
        verifiedAnswer: data.solved_answer,
        verifiedConfidence: data.confidence,
        verifiedReasoning: data.reasoning,
        verifiedAt: new Date(),
      },
    });

    return NextResponse.json({
      ok: true,
      status,
      solvedAnswer: data.solved_answer,
      storedKey: question.correctAnswer,
      confidence: data.confidence,
      reasoning: data.reasoning,
    });
  } catch (err) {
    const mapped = llmErrorToResponse(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
