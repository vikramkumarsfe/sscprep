import { cn } from "@/lib/utils";

interface CodeTextProps {
  text: string;
  className?: string;
}

type Segment =
  | { type: "text"; content: string }
  | { type: "code"; lang?: string; content: string };

const CODE_LINE_HINT =
  /^\s*(#include|int\s+main|def\s+\w+|class\s+\w+|SELECT\s+|FROM\s+|WHERE\s+|INSERT\s+|UPDATE\s+|DELETE\s+|for\s*\(|while\s*\(|if\s*\(|return\b|printf\(|print\(|console\.log|\{|\}|;\s*$)/i;

function splitIntoSegments(input: string): Segment[] {
  const normalized = input.replace(/\r\n/g, "\n");
  const segments: Segment[] = [];

  // First handle explicit fenced code blocks ```lang ... ```
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      pushPlainOrDetectedCode(segments, normalized.slice(lastIndex, match.index));
    }
    segments.push({
      type: "code",
      lang: match[1] || undefined,
      content: match[2].replace(/\n$/, ""),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) {
    pushPlainOrDetectedCode(segments, normalized.slice(lastIndex));
  }

  return segments;
}

function pushPlainOrDetectedCode(segments: Segment[], chunk: string) {
  const paragraphs = chunk.split(/\n{2,}/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    const lines = para.split("\n");
    const looksLikeCode =
      lines.length >= 2 &&
      (lines.some((l) => /^(\s{2,}|\t)/.test(l)) ||
        lines.filter((l) => CODE_LINE_HINT.test(l)).length >= 2 ||
        (lines.length >= 1 && CODE_LINE_HINT.test(lines[0]) && para.includes(";")));

    if (looksLikeCode) {
      segments.push({ type: "code", content: para.replace(/^\n+|\n+$/g, "") });
    } else {
      segments.push({ type: "text", content: trimmed });
    }
  }
}

export function CodeText({ text, className }: CodeTextProps) {
  const segments = splitIntoSegments(text);

  if (segments.length === 0) {
    return <span className={className}>{text}</span>;
  }

  return (
    <div className={cn("space-y-3", className)}>
      {segments.map((seg, i) =>
        seg.type === "code" ? (
          <div
            key={i}
            className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 text-slate-100"
          >
            {seg.lang && (
              <div className="border-b border-slate-700 px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                {seg.lang}
              </div>
            )}
            <pre className="p-3.5 text-xs sm:text-sm font-mono leading-relaxed whitespace-pre">
              <code>{seg.content}</code>
            </pre>
          </div>
        ) : (
          <p key={i} className="whitespace-pre-wrap leading-relaxed">
            {seg.content}
          </p>
        )
      )}
    </div>
  );
}
