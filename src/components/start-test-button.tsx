"use client";

import { Loader2, Play, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface StartTestButtonProps {
  mockTestId: string;
  hasInProgress: boolean;
  label?: string;
  forceNew?: boolean;
}

export function StartTestButton({
  mockTestId,
  hasInProgress,
  label,
  forceNew = false,
}: StartTestButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tests/${mockTestId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceNew }),
      });
      const data = await res.json();
      if (!res.ok || !data.attemptId) {
        setError(data.error ?? "Could not start test.");
        return;
      }
      router.push(`/tests/${mockTestId}/attempt/${data.attemptId}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={handleStart}
        disabled={loading}
        className={hasInProgress && !forceNew ? "btn-primary px-3 py-1.5 text-xs bg-amber-600 hover:bg-amber-700" : "btn-primary px-3 py-1.5 text-xs"}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : forceNew ? (
          <RotateCcw className="h-3.5 w-3.5" />
        ) : (
          <Play className="h-3.5 w-3.5" />
        )}
        {label ?? (hasInProgress ? "Resume Test" : "Start Test")}
      </button>
      {error && <span className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{error}</span>}
    </div>
  );
}
