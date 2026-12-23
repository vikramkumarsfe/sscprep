# MockLab — Mock Test & Result Analyzer

A personal, mobile-friendly web app with dark mode for attempting mock tests (e.g., SSC IMD Paper 2 CS & IT), importing past attempts, computing deterministic weak-topic analytics, and using optional server-side AI helpers.

## Tech Stack

- **Next.js (App Router)** + **TypeScript** + **Tailwind CSS v4**
- **SQLite** with **Prisma ORM v6** (`prisma/dev.db`)
- **Zod** for upload & strict LLM JSON validation
- **Recharts** for score/accuracy trend charts
- **Server-only LLM service** (`src/lib/llm.ts`, guarded by `server-only`, defaulting to **Gemini**)

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

*(On Windows PowerShell where `npm.ps1` is blocked by execution policy, use `npm.cmd` and `npx.cmd` instead.)*

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Default `.env`:

```env
DATABASE_URL="file:./dev.db"

# Optional — tests and deterministic analysis work completely without an API key
LLM_PROVIDER="gemini"
LLM_MODEL="gemini-2.5-flash"
LLM_API_KEY=""
GEMINI_API_KEY=""

# Only needed when LLM_PROVIDER="openai-compatible" (e.g. Ollama, OpenRouter, Groq)
# LLM_BASE_URL="http://localhost:11434/v1"
```

### 3. Initialize the SQLite database

```bash
npx prisma generate
npx prisma db push
```

### 4. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Switching LLM Provider or Model

All LLM calls live in a single server-only file: **`src/lib/llm.ts`**. Switch provider/model purely via `.env` (restart the server after editing):

| Provider | `LLM_PROVIDER` | Example `LLM_MODEL` | Notes |
| --- | --- | --- | --- |
| Google Gemini (default) | `gemini` | `gemini-2.5-flash` | Uses `LLM_API_KEY` or `GEMINI_API_KEY` |
| OpenAI | `openai` | `gpt-4o-mini` | Uses `LLM_API_KEY` |
| Anthropic | `anthropic` | `claude-3-5-sonnet-latest` | Uses `LLM_API_KEY` |
| OpenAI-compatible (Ollama, Groq, etc.) | `openai-compatible` | `llama3.2` | Set `LLM_BASE_URL` |

If no API key is configured, or if the LLM request/JSON validation fails after retries, **taking tests, autosaving, scoring, and weak-topic analysis continue to work normally**.

---

## Pages

| Route | Purpose |
| --- | --- |
| `/` | Dashboard — KPIs, mock test cards, recent attempts, progress trend chart |
| `/upload` | Upload `.json` files or paste JSON, question-ID validation errors, past-attempt import |
| `/format` | JSON schema reference + downloadable sample mock & past-attempt files |
| `/tests/[testId]/attempt/[attemptId]` | Distraction-free test screen (timer, auto-submit, palette, mobile drawer, mark/clear, code formatting, autosave, per-question timer) |
| `/attempts/[attemptId]/result` | Deterministic score card, subject/topic breakdown, weak & `Not enough data` badges, trend chart, repeated mistakes |
| `/attempts/[attemptId]/review` | Filterable question review (`All`, `Wrong`, `Skipped`, `Marked`, `Correct`, `Key Mismatch`), code blocks, time spent, AI Explain & Verify |
| `/study-plan` | Deterministic weak topics + saved AI-prioritised study plans with clickable question IDs and completion checkboxes |

---

## Question JSON Format

Visit **`/format`** in the running app for full field docs and downloadable samples (`/api/samples/mock` and `/api/samples/past-attempt`).

```json
{
  "name": "CS & IT Mock-1",
  "exam": "SSC IMD Paper 2",
  "durationMinutes": 120,
  "marking": { "correct": 1, "wrong": -0.25, "unattempted": 0 },
  "questions": [
    {
      "id": 1,
      "question": "text, may contain code with \\n",
      "options": { "A": "opt A", "B": "opt B", "C": "opt C", "D": "opt D" },
      "correct_answer": "B",
      "category": "Operating Systems",
      "topic": "Paging",
      "explanation": ""
    }
  ]
}
```

- `topic`, `explanation`, `durationMinutes` (default `120`), and `marking` (default `+1 / -0.25 / 0`) are optional.
- To import a **past attempt**, include `"answers": { "1": "B" }` and optional `"attemptNumber"` and `"finishedAt"` (ISO timestamp). On upload, you can auto-match an existing mock test by `name` + `exam`, attach to another mock, or create a new one.

---

## Deterministic Analysis Rules (`src/lib/analysis.ts`)

All scores, percentages, trends, and weak-topic classifications are computed strictly in TypeScript (never by the LLM):

- **Score**: `correct × marking.correct + wrong × marking.wrong + skipped × marking.unattempted`
- **Accuracy**: `correct / attempted × 100`
- **Not enough data**: Topics with `< 3` questions (never marked `Weak`)
- **Weak**: `>= 3` questions **and** (`accuracy < 55%` **or** `skipRate >= 35%`)
- **Needs Work**: `>= 3` questions and `55% <= accuracy < 75%`
- **Strong**: `>= 3` questions and `accuracy >= 75%` with low skips
- **Repeated Mistakes**: Questions missed or skipped across multiple attempts of the same mock test

---

## Security Guarantees

- **No pre-submission answer leaks**: In-progress attempt Server Components and `GET /api/attempts/[attemptId]` use explicit Prisma `select` allowlists that omit `correctAnswer` and `explanation`.
- **No client-side API keys**: `src/lib/llm.ts` imports `server-only`, so API keys never enter browser bundles.
- **Read-only answer verification**: "Verify Answer Key" blind-solves without sending the stored key and only flags mismatches for your manual review — it **never** modifies `correctAnswer` automatically.

---

## Scripts

```bash
npm run dev        # Start development server
npm run typecheck  # TypeScript check (tsc --noEmit)
npm test           # Run unit tests (analysis engine + LLM JSON retry helpers)
npm run build      # Generate Prisma client + production build
npm run start      # Start production server
npm run db:push    # Sync Prisma schema to SQLite
npm run db:studio  # Inspect SQLite database in Prisma Studio
```
# sscprep
