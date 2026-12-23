"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  FileUp,
  History,
  Loader2,
  ClipboardPaste,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { cn } from "@/lib/utils";
import type { ValidationIssue } from "@/lib/validation";

interface ExistingMockOption {
  id: string;
  name: string;
  exam: string;
  questionCount: number;
  attemptCount: number;
}

interface UploadResult {
  action: "created_mock" | "created_with_attempt" | "attached_attempt";
  mockTestId: string;
  mockTestName: string;
  attemptId: string | null;
  attemptNumber: number | null;
  questionCount: number;
  untaggedCount?: number;
}

export function UploadClient({ existingMocks }: { existingMocks: ExistingMockOption[] }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<"file" | "paste">("file");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [mode, setMode] = useState<"auto" | "new" | "attach">("auto");
  const [targetMockTestId, setTargetMockTestId] = useState<string>(existingMocks[0]?.id ?? "");

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationIssue[]>([]);
  const [result, setResult] = useState<UploadResult | null>(null);

  // Detect whether pasted/uploaded JSON looks like a past attempt
  let detectedPastAttempt = false;
  let detectedName = "";
  let detectedExam = "";
  try {
    if (rawText.trim()) {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      detectedPastAttempt = Boolean(parsed.answers || parsed.attemptNumber || parsed.finishedAt);
      if (typeof parsed.name === "string") detectedName = parsed.name;
      if (typeof parsed.exam === "string") detectedExam = parsed.exam;
    }
  } catch {
    // Syntax errors will be reported on submit
  }

  const matchedExisting = existingMocks.find(
    (m) => m.name === detectedName && m.exam === detectedExam
  );

  async function handleFile(file: File | null) {
    if (!file) return;
    setErrors([]);
    setResult(null);
    setFileName(file.name);
    const text = await file.text();
    setRawText(text);
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    void handleFile(e.target.files?.[0] ?? null);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    void handleFile(file);
  }

  async function handleSubmit() {
    setErrors([]);
    setResult(null);

    if (!rawText.trim()) {
      setErrors([{ field: "file", message: "Please select a JSON file or paste JSON content first." }]);
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      setErrors([
        {
          field: "json",
          message: `Invalid JSON syntax: ${err instanceof Error ? err.message : "could not parse JSON"}. Check commas, quotes, and escape newlines inside code as \\n.`,
        },
      ]);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/mocks/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: parsed,
          mode,
          targetMockTestId: mode === "attach" ? targetMockTestId : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrors(Array.isArray(data.errors) ? data.errors : [{ field: "server", message: "Upload failed." }]);
        return;
      }

      setResult(data as UploadResult);
      router.refresh();
    } catch {
      setErrors([{ field: "network", message: "Network error while uploading. Please try again." }]);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="surface overflow-hidden">
        <div className="flex border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab("file")}
            className={cn(
              "flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition cursor-pointer",
              tab === "file"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            )}
          >
            <FileUp className="h-4 w-4" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setTab("paste")}
            className={cn(
              "flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition cursor-pointer",
              tab === "paste"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            )}
          >
            <ClipboardPaste className="h-4 w-4" />
            Paste JSON
          </button>
        </div>

        <div className="p-6 space-y-5">
          {tab === "file" ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 sm:p-10 text-center transition cursor-pointer",
                dragging
                  ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10"
                  : "border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/60 dark:bg-slate-950/50"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={onFileChange}
                className="hidden"
                data-testid="json-file-input"
              />
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                <FileJson className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                {fileName ? `Selected: ${fileName}` : "Drop your JSON file here, or click to browse"}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Supports question papers and past-attempt exports with recorded answers
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="json-textarea" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Paste mock test JSON
              </label>
              <textarea
                id="json-textarea"
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setFileName(null);
                  setErrors([]);
                  setResult(null);
                }}
                rows={12}
                placeholder='{"name": "CS & IT Mock-1", "exam": "SSC IMD Paper 2", "questions": [...]}'
                className="input-field font-mono text-xs leading-relaxed"
              />
            </div>
          )}

          {detectedPastAttempt && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <History className="mt-0.5 h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    Past attempt detected
                  </p>
                  <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                    This file includes attempt data (`answers`, `attemptNumber`, or `finishedAt`). Choose how to import it:
                  </p>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3 text-sm">
                <label className="flex items-center gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={mode === "auto"}
                    onChange={() => setMode("auto")}
                  />
                  <span className="text-xs font-medium">
                    Auto-match{matchedExisting ? ` (${matchedExisting.name})` : ""}
                  </span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={mode === "attach"}
                    disabled={existingMocks.length === 0}
                    onChange={() => setMode("attach")}
                  />
                  <span className="text-xs font-medium">Attach to existing mock</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={mode === "new"}
                    onChange={() => setMode("new")}
                  />
                  <span className="text-xs font-medium">Create new mock</span>
                </label>
              </div>

              {mode === "attach" && existingMocks.length > 0 && (
                <select
                  value={targetMockTestId}
                  onChange={(e) => setTargetMockTestId(e.target.value)}
                  className="input-field text-sm"
                >
                  {existingMocks.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — {m.exam} ({m.questionCount} Qs, {m.attemptCount} attempts)
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-2">
              <a href="/api/samples/mock" className="btn-ghost text-xs">
                <Download className="h-3.5 w-3.5" />
                Sample Mock JSON
              </a>
              <a href="/api/samples/past-attempt" className="btn-ghost text-xs">
                <Download className="h-3.5 w-3.5" />
                Sample Past Attempt
              </a>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || !rawText.trim()}
              className="btn-primary"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {detectedPastAttempt ? "Validate & Import Attempt" : "Validate & Upload Mock"}
            </button>
          </div>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-5 space-y-3" role="alert">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <h2 className="text-sm font-semibold">
              Validation failed ({errors.length} {errors.length === 1 ? "issue" : "issues"})
            </h2>
          </div>
          <div className="overflow-x-auto rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900">
            <table className="min-w-full divide-y divide-rose-100 dark:divide-rose-900/50 text-left text-xs sm:text-sm">
              <thead className="bg-rose-50/70 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200">
                <tr>
                  <th className="px-3.5 py-2 font-semibold whitespace-nowrap">Question ID</th>
                  <th className="px-3.5 py-2 font-semibold whitespace-nowrap">Field</th>
                  <th className="px-3.5 py-2 font-semibold">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {errors.map((err, idx) => (
                  <tr key={idx}>
                    <td className="px-3.5 py-2 font-mono text-rose-700 dark:text-rose-300 whitespace-nowrap">
                      {err.questionId !== undefined ? `#${err.questionId}` : "—"}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {err.field}
                    </td>
                    <td className="px-3.5 py-2 text-slate-800 dark:text-slate-200">{err.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                {result.action === "attached_attempt"
                  ? `Imported Attempt #${result.attemptNumber} for "${result.mockTestName}"`
                  : result.action === "created_with_attempt"
                  ? `Created "${result.mockTestName}" and imported Attempt #${result.attemptNumber}`
                  : `Uploaded "${result.mockTestName}" (${result.questionCount} questions)`}
              </h2>
              <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">
                {result.untaggedCount
                  ? `${result.untaggedCount} question(s) are missing a topic — you can auto-tag them with AI later.`
                  : "All questions validated and saved to SQLite."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {result.attemptId && (
              <Link href={`/attempts/${result.attemptId}/result`} className="btn-primary text-xs">
                View Result
              </Link>
            )}
            <Link href="/" className="btn-secondary text-xs">
              Back to Dashboard
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
