"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {error.message || "An unexpected error occurred."}
      </p>
      <button type="button" onClick={() => reset()} className="btn-primary mt-6">
        Try Again
      </button>
    </div>
  );
}
