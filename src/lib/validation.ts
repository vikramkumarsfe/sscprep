import { z } from "zod";

export const OPTION_KEYS = ["A", "B", "C", "D"] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

export const DEFAULT_DURATION_MINUTES = 120;
export const DEFAULT_MARKING = {
  correct: 1,
  wrong: -0.25,
  unattempted: 0,
} as const;

export interface ValidationIssue {
  questionId?: number | string;
  field: string;
  message: string;
}

export interface NormalizedQuestion {
  externalId: number;
  text: string;
  options: Record<OptionKey, string>;
  correctAnswer: OptionKey;
  category: string;
  topic: string | null;
  explanation: string | null;
}

export interface NormalizedMockUpload {
  name: string;
  exam: string;
  durationMinutes: number;
  marking: {
    correct: number;
    wrong: number;
    unattempted: number;
  };
  questions: NormalizedQuestion[];
  isPastAttempt: boolean;
  answers: Record<number, OptionKey | null>;
  attemptNumber: number | null;
  finishedAt: Date | null;
}

export type MockUploadValidationResult =
  | { ok: true; data: NormalizedMockUpload }
  | { ok: false; errors: ValidationIssue[] };

function isOptionKey(value: unknown): value is OptionKey {
  return typeof value === "string" && (OPTION_KEYS as readonly string[]).includes(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateMockUploadJson(raw: unknown): MockUploadValidationResult {
  const errors: ValidationIssue[] = [];

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ok: false,
      errors: [
        {
          field: "root",
          message: "JSON root must be an object with name, exam, and questions.",
        },
      ],
    };
  }

  const obj = raw as Record<string, unknown>;

  const name = asNonEmptyString(obj.name);
  if (!name) {
    errors.push({ field: "name", message: '"name" is required and must be a non-empty string.' });
  }

  const exam = asNonEmptyString(obj.exam);
  if (!exam) {
    errors.push({ field: "exam", message: '"exam" is required and must be a non-empty string.' });
  }

  let durationMinutes = DEFAULT_DURATION_MINUTES;
  if (obj.durationMinutes !== undefined && obj.durationMinutes !== null) {
    if (
      typeof obj.durationMinutes !== "number" ||
      !Number.isFinite(obj.durationMinutes) ||
      !Number.isInteger(obj.durationMinutes) ||
      obj.durationMinutes <= 0 ||
      obj.durationMinutes > 600
    ) {
      errors.push({
        field: "durationMinutes",
        message: '"durationMinutes" must be a whole number between 1 and 600.',
      });
    } else {
      durationMinutes = obj.durationMinutes;
    }
  }

  let marking = {
    correct: DEFAULT_MARKING.correct as number,
    wrong: DEFAULT_MARKING.wrong as number,
    unattempted: DEFAULT_MARKING.unattempted as number,
  };
  if (obj.marking !== undefined && obj.marking !== null) {
    if (typeof obj.marking !== "object" || Array.isArray(obj.marking)) {
      errors.push({
        field: "marking",
        message: '"marking" must be an object with numeric correct, wrong, and unattempted fields.',
      });
    } else {
      const m = obj.marking as Record<string, unknown>;
      for (const key of ["correct", "wrong", "unattempted"] as const) {
        if (m[key] === undefined) continue;
        if (typeof m[key] !== "number" || !Number.isFinite(m[key])) {
          errors.push({
            field: `marking.${key}`,
            message: `"marking.${key}" must be a valid finite number.`,
          });
        } else {
          marking[key] = m[key] as number;
        }
      }
    }
  }

  const normalizedQuestions: NormalizedQuestion[] = [];
  const seenIds = new Set<number>();

  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    errors.push({
      field: "questions",
      message: '"questions" is required and must be a non-empty array.',
    });
  } else {
    obj.questions.forEach((item, index) => {
      const fallbackLabel = `index ${index}`;
      if (item === null || typeof item !== "object" || Array.isArray(item)) {
        errors.push({
          questionId: fallbackLabel,
          field: `questions[${index}]`,
          message: `Question at index ${index} must be an object.`,
        });
        return;
      }

      const q = item as Record<string, unknown>;
      let qId: number | undefined;
      let displayId: number | string = fallbackLabel;

      if (
        typeof q.id !== "number" ||
        !Number.isInteger(q.id) ||
        q.id <= 0
      ) {
        errors.push({
          questionId: typeof q.id === "string" || typeof q.id === "number" ? q.id : fallbackLabel,
          field: `questions[${index}].id`,
          message: `Question at index ${index} has invalid "id" (${JSON.stringify(q.id)}). Must be a positive integer.`,
        });
      } else {
        qId = q.id;
        displayId = q.id;
        if (seenIds.has(q.id)) {
          errors.push({
            questionId: q.id,
            field: `questions[${index}].id`,
            message: `Duplicate question id ${q.id}. Each question id must be unique within a mock test.`,
          });
        } else {
          seenIds.add(q.id);
        }
      }

      const text = typeof q.question === "string" ? q.question : "";
      if (text.trim().length === 0) {
        errors.push({
          questionId: displayId,
          field: "question",
          message: `Question ${displayId}: "question" text is required and cannot be empty.`,
        });
      }

      const options: Record<OptionKey, string> = { A: "", B: "", C: "", D: "" };
      if (q.options === null || typeof q.options !== "object" || Array.isArray(q.options)) {
        errors.push({
          questionId: displayId,
          field: "options",
          message: `Question ${displayId}: "options" must be an object containing keys A, B, C, and D.`,
        });
      } else {
        const rawOpts = q.options as Record<string, unknown>;
        for (const key of OPTION_KEYS) {
          const val = rawOpts[key];
          if (typeof val !== "string" || val.trim().length === 0) {
            errors.push({
              questionId: displayId,
              field: `options.${key}`,
              message: `Question ${displayId}: option "${key}" is required and cannot be empty.`,
            });
          } else {
            options[key] = val;
          }
        }
      }

      if (!isOptionKey(q.correct_answer)) {
        errors.push({
          questionId: displayId,
          field: "correct_answer",
          message: `Question ${displayId}: invalid "correct_answer" (${JSON.stringify(q.correct_answer)}). Must be one of "A", "B", "C", or "D".`,
        });
      }

      const category = asNonEmptyString(q.category);
      if (!category) {
        errors.push({
          questionId: displayId,
          field: "category",
          message: `Question ${displayId}: "category" is required and cannot be empty.`,
        });
      }

      let topic: string | null = null;
      if (q.topic !== undefined && q.topic !== null) {
        if (typeof q.topic !== "string") {
          errors.push({
            questionId: displayId,
            field: "topic",
            message: `Question ${displayId}: "topic" must be a string when provided.`,
          });
        } else {
          topic = q.topic.trim() || null;
        }
      }

      let explanation: string | null = null;
      if (q.explanation !== undefined && q.explanation !== null) {
        if (typeof q.explanation !== "string") {
          errors.push({
            questionId: displayId,
            field: "explanation",
            message: `Question ${displayId}: "explanation" must be a string when provided.`,
          });
        } else {
          explanation = q.explanation.trim() || null;
        }
      }

      if (qId !== undefined && text.trim() && isOptionKey(q.correct_answer) && category) {
        normalizedQuestions.push({
          externalId: qId,
          text,
          options,
          correctAnswer: q.correct_answer,
          category,
          topic,
          explanation,
        });
      }
    });
  }

  // Optional past-attempt fields
  const hasAnswers = obj.answers !== undefined && obj.answers !== null;
  const hasAttemptNumber = obj.attemptNumber !== undefined && obj.attemptNumber !== null;
  const hasFinishedAt = obj.finishedAt !== undefined && obj.finishedAt !== null;
  const isPastAttempt = hasAnswers || hasAttemptNumber || hasFinishedAt;

  const answers: Record<number, OptionKey | null> = {};
  if (hasAnswers) {
    if (typeof obj.answers !== "object" || Array.isArray(obj.answers)) {
      errors.push({
        field: "answers",
        message: '"answers" must be an object mapping question id strings to "A", "B", "C", or "D".',
      });
    } else {
      const rawAnswers = obj.answers as Record<string, unknown>;
      for (const [key, val] of Object.entries(rawAnswers)) {
        const numKey = Number(key);
        if (!Number.isInteger(numKey) || numKey <= 0) {
          errors.push({
            questionId: key,
            field: `answers.${key}`,
            message: `Answers key "${key}" is not a valid positive integer question id.`,
          });
          continue;
        }
        if (seenIds.size > 0 && !seenIds.has(numKey)) {
          errors.push({
            questionId: numKey,
            field: `answers.${key}`,
            message: `Answer provided for unknown question id ${numKey}.`,
          });
          continue;
        }
        if (val === null || val === "") {
          answers[numKey] = null;
        } else if (isOptionKey(val)) {
          answers[numKey] = val;
        } else {
          errors.push({
            questionId: numKey,
            field: `answers.${key}`,
            message: `Question ${numKey}: invalid recorded answer (${JSON.stringify(val)}). Must be "A", "B", "C", "D", or empty.`,
          });
        }
      }
    }
  }

  let attemptNumber: number | null = null;
  if (hasAttemptNumber) {
    if (
      typeof obj.attemptNumber !== "number" ||
      !Number.isInteger(obj.attemptNumber) ||
      obj.attemptNumber <= 0
    ) {
      errors.push({
        field: "attemptNumber",
        message: '"attemptNumber" must be a positive integer.',
      });
    } else {
      attemptNumber = obj.attemptNumber;
    }
  }

  let finishedAt: Date | null = null;
  if (hasFinishedAt) {
    if (typeof obj.finishedAt !== "string") {
      errors.push({
        field: "finishedAt",
        message: '"finishedAt" must be a valid ISO date/time string.',
      });
    } else {
      const parsed = new Date(obj.finishedAt);
      if (Number.isNaN(parsed.getTime())) {
        errors.push({
          field: "finishedAt",
          message: `"finishedAt" ("${obj.finishedAt}") is not a valid date/time.`,
        });
      } else {
        finishedAt = parsed;
      }
    }
  }

  if (errors.length > 0 || !name || !exam) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      exam,
      durationMinutes,
      marking,
      questions: normalizedQuestions,
      isPastAttempt,
      answers,
      attemptNumber,
      finishedAt,
    },
  };
}

export const saveResponseSchema = z.object({
  questionId: z.string().min(1),
  selectedAnswer: z.enum(["A", "B", "C", "D"]).nullable().optional(),
  isMarkedForReview: z.boolean().optional(),
  isVisited: z.boolean().optional(),
  timeDeltaSeconds: z.number().int().min(0).max(3600).optional(),
  elapsedSeconds: z.number().int().min(0).max(86400).optional(),
});
