import { Download, Upload } from "lucide-react";
import Link from "next/link";
import { SAMPLE_MOCK_PAPER, SAMPLE_PAST_ATTEMPT } from "@/lib/sample-data";

const fieldDocs = [
  { field: "name", type: "string", required: true, note: "Display title of the mock test (e.g., CS & IT Mock-1)." },
  { field: "exam", type: "string", required: true, note: "Exam label (e.g., SSC IMD Paper 2)." },
  { field: "durationMinutes", type: "integer", required: false, note: "Defaults to 120 minutes (1–600)." },
  { field: "marking", type: "object", required: false, note: 'Defaults to { "correct": 1, "wrong": -0.25, "unattempted": 0 }.' },
  { field: "questions[].id", type: "integer", required: true, note: "Unique positive integer within the mock test." },
  { field: "questions[].question", type: "string", required: true, note: "Question prompt. May contain code with \\n or ```fenced``` blocks." },
  { field: "questions[].options", type: "object", required: true, note: 'Must have non-empty "A", "B", "C", and "D" strings.' },
  { field: "questions[].correct_answer", type: '"A"|"B"|"C"|"D"', required: true, note: "Correct option key. Never sent to the browser before submission." },
  { field: "questions[].category", type: "string", required: true, note: "Subject name (e.g., Operating Systems, DBMS)." },
  { field: "questions[].topic", type: "string", required: false, note: "Optional sub-topic. Missing topics can be auto-tagged with LLM." },
  { field: "questions[].explanation", type: "string", required: false, note: "Optional solution text shown on Review after submission." },
  { field: "answers", type: "object", required: false, note: 'Past-attempt import: maps question id string to "A"-"D", e.g. { "1": "B" }.' },
  { field: "attemptNumber", type: "integer", required: false, note: "Past-attempt import: explicit attempt number (auto-increments if omitted)." },
  { field: "finishedAt", type: "ISO string", required: false, note: 'Past-attempt import: completion timestamp, e.g. "2026-12-20T11:30:00Z".' },
];

export default function FormatGuidePage() {
  const miniExample = {
    name: "CS & IT Mock-1",
    exam: "SSC IMD Paper 2",
    durationMinutes: 120,
    marking: { correct: 1, wrong: -0.25, unattempted: 0 },
    questions: SAMPLE_MOCK_PAPER.questions.slice(0, 2),
  };

  const pastAttemptSnippet = {
    name: SAMPLE_PAST_ATTEMPT.name,
    exam: SAMPLE_PAST_ATTEMPT.exam,
    attemptNumber: SAMPLE_PAST_ATTEMPT.attemptNumber,
    finishedAt: SAMPLE_PAST_ATTEMPT.finishedAt,
    answers: { "1": "B", "2": "A" },
    questions: SAMPLE_PAST_ATTEMPT.questions.slice(0, 2),
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            JSON Format Guide
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Use this schema to upload new mock papers or import past attempts with recorded answers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/samples/mock" className="btn-primary">
            <Download className="h-4 w-4" />
            Download Sample Mock
          </a>
          <a href="/api/samples/past-attempt" className="btn-secondary">
            <Download className="h-4 w-4" />
            Sample Past Attempt
          </a>
        </div>
      </div>

      <section className="surface overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Field Reference</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Field</th>
                <th className="px-5 py-2.5">Type</th>
                <th className="px-5 py-2.5">Required</th>
                <th className="px-5 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {fieldDocs.map((row) => (
                <tr key={row.field}>
                  <td className="px-5 py-2.5 font-mono text-xs text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                    {row.field}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.type}
                  </td>
                  <td className="px-5 py-2.5 whitespace-nowrap">
                    {row.required ? (
                      <span className="inline-flex rounded-full bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                        Required
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                        Optional
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                    {row.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Question Paper Example
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">12-Q full sample downloadable above</span>
          </div>
          <pre className="max-h-96 overflow-auto bg-slate-950 p-4 text-xs font-mono leading-relaxed text-slate-100">
            <code>{JSON.stringify(miniExample, null, 2)}</code>
          </pre>
        </div>

        <div className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Past Attempt Import Example
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Adds historical trend data</span>
          </div>
          <pre className="max-h-96 overflow-auto bg-slate-950 p-4 text-xs font-mono leading-relaxed text-slate-100">
            <code>{JSON.stringify(pastAttemptSnippet, null, 2)}</code>
          </pre>
        </div>
      </section>

      <div className="flex justify-end">
        <Link href="/upload" className="btn-primary">
          <Upload className="h-4 w-4" />
          Go to Upload Page
        </Link>
      </div>
    </div>
  );
}
