"use client";

import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface AutoTagButtonProps {
  mockTestId: string;
  untaggedCount: number;
}

export function AutoTagButton({ mockTestId, untaggedCount }: AutoTagButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (untaggedCount === 0 && !message) {
    return null;
  }

  async function handleTag() {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/llm/tag-topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockTestId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to auto-tag topics.");
        return;
      }
      setMessage(
        data.taggedCount > 0
          ? `Tagged ${data.taggedCount} question(s) and saved.`
          : "All questions are already tagged."
      );
      router.refresh();
    } catch {
      setError("Network error while tagging topics.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {untaggedCount > 0 && (
          <button
            type="button"
            onClick={handleTag}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Auto-tag {untaggedCount} untagged Q{untaggedCount === 1 ? "" : "s"}
          </button>
        )}
        {message && (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {message}
          </span>
        )}
      </div>
      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">{error}</p>
      )}
    </div>
  );
}
