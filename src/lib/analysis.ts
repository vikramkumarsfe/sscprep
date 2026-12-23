export const WEAK_TOPIC_MIN_QUESTIONS = 3;
export const WEAK_ACCURACY_THRESHOLD = 55; // percent
export const WEAK_SKIP_RATE_THRESHOLD = 35; // percent
export const STRONG_ACCURACY_THRESHOLD = 75; // percent

export type TopicStatus = "weak" | "needs_work" | "strong" | "not_enough_data";

export interface AnalysisQuestionInput {
  id: string;
  externalId: number;
  category: string;
  topic: string | null;
  correctAnswer: string;
}

export interface AnalysisResponseInput {
  questionId: string;
  selectedAnswer: string | null;
  isMarkedForReview: boolean;
  timeSpentSeconds: number;
}

export interface MarkingScheme {
  correct: number;
  wrong: number;
  unattempted: number;
}

export interface BreakdownRow {
  key: string;
  label: string;
  category?: string;
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  marked: number;
  accuracy: number; // correct / attempted * 100 (0 when attempted = 0)
  skipRate: number; // skipped / total * 100
  totalTimeSeconds: number;
  avgTimeSeconds: number;
  status: TopicStatus;
  reasons: string[];
  questionExternalIds: number[];
  weakQuestionExternalIds: number[];
}

export interface AttemptSummary {
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  marked: number;
  score: number;
  maxScore: number;
  scorePercent: number;
  accuracy: number;
  totalTimeSeconds: number;
  avgTimePerQuestion: number;
  subjectBreakdown: BreakdownRow[];
  topicBreakdown: BreakdownRow[];
  weakTopics: BreakdownRow[];
}

export interface TrendPoint {
  attemptId: string;
  attemptNumber: number;
  date: string;
  score: number;
  maxScore: number;
  scorePercent: number;
  accuracy: number;
  correct: number;
  wrong: number;
  skipped: number;
  totalTimeSeconds: number;
  isImported: boolean;
}

export interface RepeatedMistake {
  questionId: string;
  externalId: number;
  category: string;
  topic: string | null;
  wrongCount: number;
  skippedCount: number;
  attemptNumbers: number[];
  latestAttemptId: string;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function classifyTopic(stats: {
  total: number;
  attempted: number;
  accuracy: number;
  skipRate: number;
}): { status: TopicStatus; reasons: string[] } {
  if (stats.total < WEAK_TOPIC_MIN_QUESTIONS) {
    return {
      status: "not_enough_data",
      reasons: [`Only ${stats.total} question${stats.total === 1 ? "" : "s"} (need ≥ ${WEAK_TOPIC_MIN_QUESTIONS})`],
    };
  }

  const reasons: string[] = [];
  const lowAccuracy = stats.attempted > 0 && stats.accuracy < WEAK_ACCURACY_THRESHOLD;
  const highSkip = stats.skipRate >= WEAK_SKIP_RATE_THRESHOLD;

  if (lowAccuracy) {
    reasons.push(`Low accuracy (${round1(stats.accuracy)}%)`);
  }
  if (highSkip) {
    reasons.push(`Many skipped (${round1(stats.skipRate)}%)`);
  }

  if (lowAccuracy || highSkip) {
    return { status: "weak", reasons };
  }

  if (stats.accuracy >= STRONG_ACCURACY_THRESHOLD) {
    return { status: "strong", reasons: ["Strong accuracy"] };
  }

  return {
    status: "needs_work",
    reasons: [`Moderate accuracy (${round1(stats.accuracy)}%)`],
  };
}

function buildBreakdown(
  questions: AnalysisQuestionInput[],
  responseMap: Map<string, AnalysisResponseInput>,
  getGroup: (q: AnalysisQuestionInput) => { key: string; label: string; category?: string }
): BreakdownRow[] {
  const groups = new Map<
    string,
    {
      label: string;
      category?: string;
      total: number;
      attempted: number;
      correct: number;
      wrong: number;
      skipped: number;
      marked: number;
      totalTimeSeconds: number;
      questionExternalIds: number[];
      weakQuestionExternalIds: number[];
    }
  >();

  for (const q of questions) {
    const info = getGroup(q);
    let g = groups.get(info.key);
    if (!g) {
      g = {
        label: info.label,
        category: info.category,
        total: 0,
        attempted: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        marked: 0,
        totalTimeSeconds: 0,
        questionExternalIds: [],
        weakQuestionExternalIds: [],
      };
      groups.set(info.key, g);
    }

    const r = responseMap.get(q.id);
    g.total += 1;
    g.questionExternalIds.push(q.externalId);
    if (r?.isMarkedForReview) g.marked += 1;
    if (r?.timeSpentSeconds) g.totalTimeSeconds += r.timeSpentSeconds;

    if (!r || !r.selectedAnswer) {
      g.skipped += 1;
      g.weakQuestionExternalIds.push(q.externalId);
    } else if (r.selectedAnswer === q.correctAnswer) {
      g.attempted += 1;
      g.correct += 1;
    } else {
      g.attempted += 1;
      g.wrong += 1;
      g.weakQuestionExternalIds.push(q.externalId);
    }
  }

  const rows: BreakdownRow[] = Array.from(groups.entries()).map(([key, g]) => {
    const accuracy = g.attempted > 0 ? round1((g.correct / g.attempted) * 100) : 0;
    const skipRate = g.total > 0 ? round1((g.skipped / g.total) * 100) : 0;
    const avgTimeSeconds = g.total > 0 ? Math.round(g.totalTimeSeconds / g.total) : 0;
    const { status, reasons } = classifyTopic({
      total: g.total,
      attempted: g.attempted,
      accuracy,
      skipRate,
    });

    return {
      key,
      label: g.label,
      category: g.category,
      total: g.total,
      attempted: g.attempted,
      correct: g.correct,
      wrong: g.wrong,
      skipped: g.skipped,
      marked: g.marked,
      accuracy,
      skipRate,
      totalTimeSeconds: g.totalTimeSeconds,
      avgTimeSeconds,
      status,
      reasons,
      questionExternalIds: g.questionExternalIds.sort((a, b) => a - b),
      weakQuestionExternalIds: g.weakQuestionExternalIds.sort((a, b) => a - b),
    };
  });

  const order: Record<TopicStatus, number> = {
    weak: 0,
    needs_work: 1,
    not_enough_data: 2,
    strong: 3,
  };

  return rows.sort((a, b) => {
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return b.skipped - a.skipped;
  });
}

export function analyzeAttempt(
  questions: AnalysisQuestionInput[],
  responses: AnalysisResponseInput[],
  marking: MarkingScheme,
  attemptTotalTimeSeconds?: number
): AttemptSummary {
  const responseMap = new Map<string, AnalysisResponseInput>();
  for (const r of responses) {
    responseMap.set(r.questionId, r);
  }

  let attempted = 0;
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  let marked = 0;
  let summedQuestionTime = 0;

  for (const q of questions) {
    const r = responseMap.get(q.id);
    if (r?.isMarkedForReview) marked += 1;
    if (r?.timeSpentSeconds) summedQuestionTime += r.timeSpentSeconds;

    if (!r || !r.selectedAnswer) {
      skipped += 1;
    } else if (r.selectedAnswer === q.correctAnswer) {
      attempted += 1;
      correct += 1;
    } else {
      attempted += 1;
      wrong += 1;
    }
  }

  const totalQuestions = questions.length;
  const score = round2(
    correct * marking.correct +
      wrong * marking.wrong +
      skipped * marking.unattempted
  );
  const maxScore = round2(totalQuestions * marking.correct);
  const scorePercent = maxScore > 0 ? round1((score / maxScore) * 100) : 0;
  const accuracy = attempted > 0 ? round1((correct / attempted) * 100) : 0;
  const totalTimeSeconds =
    attemptTotalTimeSeconds && attemptTotalTimeSeconds > 0
      ? attemptTotalTimeSeconds
      : summedQuestionTime;
  const avgTimePerQuestion =
    totalQuestions > 0 ? Math.round(totalTimeSeconds / totalQuestions) : 0;

  const subjectBreakdown = buildBreakdown(questions, responseMap, (q) => ({
    key: q.category,
    label: q.category,
  }));

  const topicBreakdown = buildBreakdown(questions, responseMap, (q) => {
    const topicLabel = q.topic?.trim() || "Untagged";
    return {
      key: `${q.category}::${topicLabel}`,
      label: topicLabel,
      category: q.category,
    };
  });

  const weakTopics = topicBreakdown.filter((t) => t.status === "weak");

  return {
    totalQuestions,
    attempted,
    correct,
    wrong,
    skipped,
    marked,
    score,
    maxScore,
    scorePercent,
    accuracy,
    totalTimeSeconds,
    avgTimePerQuestion,
    subjectBreakdown,
    topicBreakdown,
    weakTopics,
  };
}

export function buildTrendPoints(
  questions: AnalysisQuestionInput[],
  marking: MarkingScheme,
  attempts: Array<{
    id: string;
    attemptNumber: number;
    finishedAt: Date | null;
    startedAt: Date;
    totalTimeSeconds: number;
    isImported: boolean;
    responses: AnalysisResponseInput[];
  }>
): TrendPoint[] {
  const sorted = [...attempts].sort((a, b) => a.attemptNumber - b.attemptNumber);
  return sorted.map((att) => {
    const summary = analyzeAttempt(questions, att.responses, marking, att.totalTimeSeconds);
    return {
      attemptId: att.id,
      attemptNumber: att.attemptNumber,
      date: (att.finishedAt ?? att.startedAt).toISOString(),
      score: summary.score,
      maxScore: summary.maxScore,
      scorePercent: summary.scorePercent,
      accuracy: summary.accuracy,
      correct: summary.correct,
      wrong: summary.wrong,
      skipped: summary.skipped,
      totalTimeSeconds: summary.totalTimeSeconds,
      isImported: att.isImported,
    };
  });
}

export function findRepeatedMistakes(
  questions: AnalysisQuestionInput[],
  attempts: Array<{
    id: string;
    attemptNumber: number;
    responses: AnalysisResponseInput[];
  }>
): RepeatedMistake[] {
  if (attempts.length < 2) return [];

  const sorted = [...attempts].sort((a, b) => a.attemptNumber - b.attemptNumber);
  const latestAttemptId = sorted[sorted.length - 1].id;
  const results: RepeatedMistake[] = [];

  for (const q of questions) {
    let wrongCount = 0;
    let skippedCount = 0;
    const mistakeAttempts: number[] = [];

    for (const att of sorted) {
      const r = att.responses.find((item) => item.questionId === q.id);
      if (!r || !r.selectedAnswer) {
        skippedCount += 1;
      } else if (r.selectedAnswer !== q.correctAnswer) {
        wrongCount += 1;
        mistakeAttempts.push(att.attemptNumber);
      }
    }

    if (wrongCount >= 2 || (wrongCount >= 1 && skippedCount >= 1) || skippedCount >= 2) {
      results.push({
        questionId: q.id,
        externalId: q.externalId,
        category: q.category,
        topic: q.topic,
        wrongCount,
        skippedCount,
        attemptNumbers: mistakeAttempts,
        latestAttemptId,
      });
    }
  }

  return results.sort((a, b) => {
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    if (b.skippedCount !== a.skippedCount) return b.skippedCount - a.skippedCount;
    return a.externalId - b.externalId;
  });
}
