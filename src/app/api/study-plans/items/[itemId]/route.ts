import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const patchSchema = z.object({
  isCompleted: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  const { itemId } = await context.params;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "isCompleted boolean is required." }, { status: 400 });
  }

  try {
    const updated = await prisma.studyPlanItem.update({
      where: { id: itemId },
      data: { isCompleted: parsed.data.isCompleted },
      select: { id: true, isCompleted: true },
    });
    return NextResponse.json({ ok: true, item: updated });
  } catch {
    return NextResponse.json({ error: "Study plan item not found." }, { status: 404 });
  }
}
