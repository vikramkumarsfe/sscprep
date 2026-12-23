import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeAttempt,
  buildTrendPoints,
  classifyTopic,
  findRepeatedMistakes,
  type AnalysisQuestionInput,
} from "../analysis.ts";

const sampleQuestions: AnalysisQuestionInput[] = [
  { id: "q1", externalId: 1, category: "OS", topic: "Paging", correctAnswer: "B" },
  { id: "q2", externalId: 2, category: "OS", topic: "Paging", correctAnswer: "C" },
  { id: "q3", externalId: 3, category: "OS", topic: "Paging", correctAnswer: "A" },
  { id: "q4", externalId: 4, category: "CN", topic: "Subnetting", correctAnswer: "B" },
  { id: "q5", externalId: 5, category: "CN", topic: "Subnetting", correctAnswer: "B" },
  { id: "q6", externalId: 6, category: "CN", topic: "Subnetting", correctAnswer: "B" },
  { id: "q7", externalId: 7, category: "DBMS", topic: "SQL", correctAnswer: "A" },
  { id: "q8", externalId: 8, category: "DBMS", topic: "SQL", correctAnswer: "D" },
];

describe("analysis engine", () => {
  it("computes score, accuracy, skipped, and marking accurately", () => {
    const result = analyzeAttempt(
      sampleQuestions,
      [
        { questionId: "q1", selectedAnswer: "B", isMarkedForReview: false, timeSpentSeconds: 30 },
        { questionId: "q2", selectedAnswer: "A", isMarkedForReview: true, timeSpentSeconds: 45 },
        { questionId: "q3", selectedAnswer: null, isMarkedForReview: false, timeSpentSeconds: 10 },
        { questionId: "q4", selectedAnswer: "B", isMarkedForReview: false, timeSpentSeconds: 20 },
        { questionId: "q5", selectedAnswer: null, isMarkedForReview: false, timeSpentSeconds: 5 },
        { questionId: "q6", selectedAnswer: null, isMarkedForReview: false, timeSpentSeconds: 5 },
        { questionId: "q7", selectedAnswer: "A", isMarkedForReview: false, timeSpentSeconds: 15 },
        { questionId: "q8", selectedAnswer: "C", isMarkedForReview: false, timeSpentSeconds: 25 },
      ],
      { correct: 1, wrong: -0.25, unattempted: 0 }
    );

    assert.equal(result.totalQuestions, 8);
    assert.equal(result.attempted, 5);
    assert.equal(result.correct, 3);
    assert.equal(result.wrong, 2);
    assert.equal(result.skipped, 3);
    assert.equal(result.marked, 1);
    assert.equal(result.score, 2.5); // 3 - 0.5
    assert.equal(result.maxScore, 8);
    assert.equal(result.accuracy, 60);
    assert.equal(result.totalTimeSeconds, 155);

    const paging = result.topicBreakdown.find((t) => t.label === "Paging");
    assert.ok(paging);
    assert.equal(paging.status, "weak"); // 50% accuracy < 55%

    const subnetting = result.topicBreakdown.find((t) => t.label === "Subnetting");
    assert.ok(subnetting);
    assert.equal(subnetting.status, "weak"); // 66.7% skipped >= 35%

    const sql = result.topicBreakdown.find((t) => t.label === "SQL");
    assert.ok(sql);
    assert.equal(sql.status, "not_enough_data"); // only 2 questions < 3
  });

  it("classifies fewer than 3 questions as not_enough_data even at 0% accuracy", () => {
    const res = classifyTopic({ total: 2, attempted: 2, accuracy: 0, skipRate: 0 });
    assert.equal(res.status, "not_enough_data");
  });

  it("builds trend points and finds repeated mistakes across attempts", () => {
    const attempts = [
      {
        id: "a1",
        attemptNumber: 1,
        startedAt: new Date("2026-12-01T10:00:00Z"),
        finishedAt: new Date("2026-12-01T10:20:00Z"),
        totalTimeSeconds: 1200,
        isImported: true,
        responses: [
          { questionId: "q1", selectedAnswer: "A", isMarkedForReview: false, timeSpentSeconds: 30 },
          { questionId: "q2", selectedAnswer: "A", isMarkedForReview: false, timeSpentSeconds: 30 },
          { questionId: "q3", selectedAnswer: null, isMarkedForReview: false, timeSpentSeconds: 10 },
        ],
      },
      {
        id: "a2",
        attemptNumber: 2,
        startedAt: new Date("2026-12-05T10:00:00Z"),
        finishedAt: new Date("2026-12-05T10:15:00Z"),
        totalTimeSeconds: 900,
        isImported: false,
        responses: [
          { questionId: "q1", selectedAnswer: "B", isMarkedForReview: false, timeSpentSeconds: 20 },
          { questionId: "q2", selectedAnswer: "D", isMarkedForReview: false, timeSpentSeconds: 25 },
          { questionId: "q3", selectedAnswer: null, isMarkedForReview: false, timeSpentSeconds: 15 },
        ],
      },
    ];

    const trends = buildTrendPoints(sampleQuestions.slice(0, 3), { correct: 1, wrong: -0.25, unattempted: 0 }, attempts);
    assert.equal(trends.length, 2);
    assert.equal(trends[0].score, -0.5);
    assert.equal(trends[1].score, 0.75);

    const repeated = findRepeatedMistakes(sampleQuestions.slice(0, 3), attempts);
    const q2 = repeated.find((m) => m.externalId === 2);
    assert.ok(q2);
    assert.equal(q2.wrongCount, 2);
    assert.deepEqual(q2.attemptNumbers, [1, 2]);
  });
});
