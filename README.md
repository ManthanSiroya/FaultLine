# FaultLine

Repository-native developer assessment workspace powered by Next.js 15, Monaco Editor, an offline TypeScript/Vitest Web Worker, and Gemini-backed polyglot fault injection and evaluation.

## Workflow Architecture

1. **Recruiter Setup** — Load built-in multi-file TypeScript repositories (**PulsePay Checkout Engine**, **SyncBoard Task Pipeline**) or index any public/private GitHub repository (up to 1,000 files with lazy on-demand hydration, search, and `Code Only` filtering). Configure bug category, difficulty, bug count, cross-file propagation, time limit, and focus prompt.
2. **Candidate IDE + Dual Test Engine** — Full-height 3-zone workspace with a Jira-style incident ticket, progressive telemetry-logged hints, pauseable countdown timer, multi-tab editable Monaco Editor, and collapsible test/console drawer:
   - **Offline Vitest Worker** (`src/workers/tsTestWorker.ts`) for JS/TS assessments.
   - **AI Polyglot Verifier** (`/api/verify-code`) for C, C++, Python, Java, Go, Rust, and other languages.
3. **3-Way Evaluation Report** — Side-by-side comparison across **Candidate**, **Actual (Original)**, and **Optimal** approaches featuring an interactive Monaco `DiffEditor` with 4 comparison lenses, a 4-axis SVG rubric radar chart, debugging journey timeline, code-anchored follow-up questions, JSON export, and ATS/PDF print styles.

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling & Theme:** Tailwind CSS v4, `next-themes` (dark/light), Inter + JetBrains Mono
- **State & Editor:** Zustand (persisting `demoMode` only), `@monaco-editor/react`, Lucide icons
- **AI & Runtime:** `@google/genai` (shared client with `thinkingLevel: "LOW"`, 25s timeout, retry, model fallback, and `AbortSignal` cancellation), surgical search-and-replace patching, browser Web Worker transpiler

## Local Setup

```bash
npm install
cp .env.example .env.local   # optional — Instant Demo works without keys
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Live AI only | Enables `/api/inject-bug`, `/api/verify-code`, and `/api/evaluate`. |
| `GEMINI_MODEL` | Optional | Primary Gemini model override (`gemini-helium` default). |
| `GITHUB_TOKEN` | Optional | Higher GitHub API rate limits and private repository access. |

## Scripts

```bash
npm run dev        # Start local development server
npm run typecheck  # Run tsc --noEmit
npm run build      # Create production build
npm run start      # Serve production build
```

## Vercel Deployment

1. Push the repository to GitHub and import it into Vercel.
2. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, `GITHUB_TOKEN`) in Project Settings → Environment Variables.
3. Deploy — AI API routes export `maxDuration = 60` for reliable serverless execution.
