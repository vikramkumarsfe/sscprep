import type { TopicStatus } from "@/lib/analysis";
import { cn } from "@/lib/utils";

const META: Record<TopicStatus, { label: string; className: string }> = {
  weak: {
    label: "Weak",
    className:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-800/70",
  },
  needs_work: {
    label: "Needs Work",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-800/70",
  },
  strong: {
    label: "Strong",
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-800/70",
  },
  not_enough_data: {
    label: "Not enough data",
    className:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

export function StatusBadge({ status, className }: { status: TopicStatus; className?: string }) {
  const m = META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        m.className,
        className
      )}
    >
      {m.label}
    </span>
  );
}
