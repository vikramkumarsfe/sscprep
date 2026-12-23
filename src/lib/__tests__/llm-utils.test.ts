import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import { extractJsonString, parseAndValidateJson, runWithJsonRetry } from "../llm-utils.ts";

describe("llm JSON helpers", () => {
  it("strips markdown fences and extracts JSON", () => {
    const fenced = "```json\n{\"solved_answer\":\"B\",\"confidence\":\"high\",\"reasoning\":\"ok\"}\n```";
    assert.equal(
      extractJsonString(fenced),
      '{"solved_answer":"B","confidence":"high","reasoning":"ok"}'
    );
  });

  it("retries with validation feedback until strict schema passes", async () => {
    const schema = z.object({
      solved_answer: z.enum(["A", "B", "C", "D"]),
      confidence: z.enum(["high", "medium", "low"]),
      reasoning: z.string().min(1),
    });

    const receivedFeedback: Array<string | null> = [];
    let calls = 0;

    const result = await runWithJsonRetry(
      async (feedback) => {
        receivedFeedback.push(feedback);
        calls += 1;
        if (calls === 1) return "not valid json at all";
        if (calls === 2) return '{"solved_answer":"E","confidence":"high","reasoning":"bad key"}';
        return '```json\n{"solved_answer":"B","confidence":"high","reasoning":"verified"}\n```';
      },
      schema,
      2
    );

    assert.equal(calls, 3);
    assert.equal(receivedFeedback[0], null);
    assert.ok(receivedFeedback[1]?.includes("Invalid JSON"));
    assert.ok(receivedFeedback[2]?.includes("Schema validation failed"));
    assert.equal(result.solved_answer, "B");
  });

  it("fails clearly when validation fails past maxRetries", async () => {
    const schema = z.object({ ok: z.boolean() });
    const bad = parseAndValidateJson('{"ok": "nope"}', schema);
    assert.equal(bad.ok, false);

    await assert.rejects(
      runWithJsonRetry(async () => '{"ok":"nope"}', schema, 1),
      /Schema validation failed/
    );
  });
});
