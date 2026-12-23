import "server-only";
import type { z } from "zod";
import { runWithJsonRetry } from "./llm-utils";

export type LlmProvider = "gemini" | "openai" | "anthropic" | "openai-compatible";

export class LlmConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmConfigError";
  }
}

export class LlmRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmRequestError";
  }
}

export class LlmValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmValidationError";
  }
}

interface LlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
}

const DEFAULT_MODELS: Record<LlmProvider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-sonnet-latest",
  "openai-compatible": "gpt-4o-mini",
};

function readConfig(): LlmConfig {
  const rawProvider = (process.env.LLM_PROVIDER || "gemini").toLowerCase().trim();
  const provider: LlmProvider =
    rawProvider === "openai" ||
    rawProvider === "anthropic" ||
    rawProvider === "openai-compatible"
      ? rawProvider
      : "gemini";

  const model = (process.env.LLM_MODEL || DEFAULT_MODELS[provider]).trim();
  const apiKey = (
    process.env.LLM_API_KEY ||
    (provider === "gemini" ? process.env.GEMINI_API_KEY : "") ||
    ""
  ).trim();
  const baseUrl = process.env.LLM_BASE_URL?.trim() || undefined;

  return { provider, model, apiKey, baseUrl };
}

export function getLlmStatus(): {
  configured: boolean;
  provider: LlmProvider;
  model: string;
} {
  const cfg = readConfig();
  // openai-compatible local endpoints (e.g. Ollama) may run with an explicit base URL and dummy/no key
  const configured =
    Boolean(cfg.apiKey) || (cfg.provider === "openai-compatible" && Boolean(cfg.baseUrl));
  return {
    configured,
    provider: cfg.provider,
    model: cfg.model,
  };
}

async function callProvider(
  cfg: LlmConfig,
  system: string,
  userPrompt: string
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    if (cfg.provider === "gemini") {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cfg.model
      )}:generateContent`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": cfg.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new LlmRequestError(
          `Gemini API error (${res.status}): ${errBody.slice(0, 240) || res.statusText}`
        );
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();
      if (!text) {
        throw new LlmRequestError("Gemini returned an empty response.");
      }
      return text;
    }

    if (cfg.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: 4096,
          system,
          temperature: 0.2,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new LlmRequestError(
          `Anthropic API error (${res.status}): ${errBody.slice(0, 240) || res.statusText}`
        );
      }

      const json = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = json.content
        ?.filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("")
        .trim();
      if (!text) {
        throw new LlmRequestError("Anthropic returned an empty response.");
      }
      return text;
    }

    // OpenAI or OpenAI-compatible endpoint
    const rootUrl =
      cfg.provider === "openai-compatible" && cfg.baseUrl
        ? cfg.baseUrl.replace(/\/+$/, "")
        : "https://api.openai.com/v1";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (cfg.apiKey) {
      headers.Authorization = `Bearer ${cfg.apiKey}`;
    }

    const res = await fetch(`${rootUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new LlmRequestError(
        `LLM API error (${res.status}): ${errBody.slice(0, 240) || res.statusText}`
      );
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new LlmRequestError("LLM returned an empty response.");
    }
    return text;
  } catch (err) {
    if (err instanceof LlmRequestError || err instanceof LlmConfigError) {
      throw err;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new LlmRequestError("LLM request timed out. Please try again.");
    }
    throw new LlmRequestError(
      err instanceof Error ? err.message : "Failed to reach LLM provider."
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function callLlmJson<T>(params: {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  retries?: number;
}): Promise<{ data: T; provider: LlmProvider; model: string }> {
  const cfg = readConfig();
  if (!cfg.apiKey && !(cfg.provider === "openai-compatible" && cfg.baseUrl)) {
    throw new LlmConfigError(
      `LLM API key is not configured. Add LLM_API_KEY (or GEMINI_API_KEY for Gemini) in .env to enable AI features. Tests and deterministic analysis still work without it.`
    );
  }

  const strictSystem = `${params.system}\n\nIMPORTANT: Return ONLY a single valid JSON object matching the exact schema requested. Do not wrap in markdown fences or include prose outside JSON.`;

  try {
    const data = await runWithJsonRetry(
      async (retryFeedback) => {
        const prompt = retryFeedback
          ? `${params.prompt}\n\n${retryFeedback}`
          : params.prompt;
        return callProvider(cfg, strictSystem, prompt);
      },
      params.schema,
      params.retries ?? 2
    );

    return { data, provider: cfg.provider, model: cfg.model };
  } catch (err) {
    if (err instanceof LlmConfigError || err instanceof LlmRequestError) {
      throw err;
    }
    throw new LlmValidationError(
      err instanceof Error ? err.message : "LLM returned invalid JSON after retries."
    );
  }
}

export function llmErrorToResponse(err: unknown): { status: number; message: string } {
  if (err instanceof LlmConfigError) {
    return { status: 503, message: err.message };
  }
  if (err instanceof LlmValidationError) {
    return {
      status: 502,
      message: `AI returned invalid structured output after retries (${err.message}). Your test data and analysis are unaffected.`,
    };
  }
  if (err instanceof LlmRequestError) {
    return {
      status: 502,
      message: `${err.message} Your test data and analysis are unaffected.`,
    };
  }
  return {
    status: 500,
    message: "Unexpected AI error. Your test data and analysis are unaffected.",
  };
}
