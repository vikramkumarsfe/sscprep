import type { z } from "zod";

export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();

  // Strip ```json ... ``` or ``` ... ``` fences
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }

  // Fallback: locate first { or [ and matching last } or ]
  const firstObj = trimmed.indexOf("{");
  const lastObj = trimmed.lastIndexOf("}");
  const firstArr = trimmed.indexOf("[");
  const lastArr = trimmed.lastIndexOf("]");

  if (firstObj !== -1 && lastObj > firstObj && (firstArr === -1 || firstObj < firstArr)) {
    return trimmed.slice(firstObj, lastObj + 1);
  }
  if (firstArr !== -1 && lastArr > firstArr) {
    return trimmed.slice(firstArr, lastArr + 1);
  }

  return trimmed;
}

export function parseAndValidateJson<T>(
  raw: string,
  schema: z.ZodType<T>
): { ok: true; data: T } | { ok: false; error: string } {
  const extracted = extractJsonString(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(extracted);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : "parse error"}`,
    };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    return {
      ok: false,
      error: `Schema validation failed: ${details}`,
    };
  }

  return { ok: true, data: result.data };
}

export async function runWithJsonRetry<T>(
  invoke: (retryFeedback: string | null, attempt: number) => Promise<string>,
  schema: z.ZodType<T>,
  maxRetries = 2
): Promise<T> {
  let feedback: string | null = null;
  let lastError = "LLM returned invalid JSON.";

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const raw = await invoke(feedback, attempt);
    const validated = parseAndValidateJson(raw, schema);
    if (validated.ok) {
      return validated.data;
    }
    lastError = validated.error;
    feedback = `Your previous response failed validation (${lastError}). Reply with ONLY valid JSON matching the requested schema and no extra text or markdown fences.`;
  }

  throw new Error(lastError);
}
