import { FileJson } from "lucide-react";
import Link from "next/link";
import { UploadClient } from "@/components/upload-client";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function UploadPage() {
  const mocks = await prisma.mockTest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { questions: true, attempts: true } },
    },
  });

  const existingMocks = mocks.map((m) => ({
    id: m.id,
    name: m.name,
    exam: m.exam,
    questionCount: m._count.questions,
    attemptCount: m._count.attempts,
  }));

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Upload Mock Test
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Upload a question paper JSON or import a past attempt with your recorded answers.
          </p>
        </div>
        <Link href="/format" className="btn-secondary self-start sm:self-auto">
          <FileJson className="h-4 w-4" />
          JSON Format Guide
        </Link>
      </div>

      <UploadClient existingMocks={existingMocks} />
    </div>
  );
}
