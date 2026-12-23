import { NextResponse } from "next/server";
import { SAMPLE_MOCK_PAPER, SAMPLE_PAST_ATTEMPT } from "@/lib/sample-data";

export async function GET(
  _request: Request,
  context: { params: Promise<{ kind: string }> }
) {
  const { kind } = await context.params;

  if (kind === "past-attempt") {
    return new NextResponse(JSON.stringify(SAMPLE_PAST_ATTEMPT, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ssc-imd-past-attempt-sample.json"',
      },
    });
  }

  return new NextResponse(JSON.stringify(SAMPLE_MOCK_PAPER, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ssc-imd-mock-sample.json"',
    },
  });
}
