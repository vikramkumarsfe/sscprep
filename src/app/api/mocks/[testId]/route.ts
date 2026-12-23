import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ testId: string }> }
) {
  const { testId } = await context.params;
  try {
    await prisma.mockTest.delete({ where: { id: testId } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Mock test not found." }, { status: 404 });
  }
}
