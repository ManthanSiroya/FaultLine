import { Type } from "@google/genai";
import { NextResponse } from "next/server";
import { computeLineDiffStats, getChangedFilePaths } from "@/lib/diffUtils";
import { GeminiClientError, generateStructuredJson } from "@/lib/geminiClient";
import { truncateContextFile } from "@/lib/patchUtils";
import type {
  BugManifestItem,
  RepoFile,
  TestRunResult,
} from "@/types/assessment";

export const maxDuration = 60;

interface VerifyCodeRequestBody {
  primaryLanguage?: string;
  executionModeType?: "visible" | "hidden";
  originalFiles?: RepoFile[];
  buggyFiles?: RepoFile[];
  candidateFiles?: RepoFile[];
  testFiles?: RepoFile[];
  bugManifest?: BugManifestItem[];
  ticketSummary?: string;
}

interface GeminiVerifyPayload {
  compileError?: string;
  verifierNote: string;
  suites: Array<{
    name: string;
    filePath: string;
    tests: Array<{
      name: string;
      status: "passed" | "failed";
      durationMs: number;
      error?: string;
    }>;
  }>;
  logs: Array<{
    level: "log" | "warn" | "error";
    message: string;
  }>;
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ["verifierNote", "suites", "logs"],
  properties: {
    compileError: { type: Type.STRING },
    verifierNote: { type: Type.STRING },
    suites: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["name", "filePath", "tests"],
        properties: {
          name: { type: Type.STRING },
          filePath: { type: Type.STRING },
          tests: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ["name", "status", "durationMs"],
              properties: {
                name: { type: Type.STRING },
                status: { type: Type.STRING, enum: ["passed", "failed"] },
                durationMs: { type: Type.INTEGER },
                error: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
    logs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["level", "message"],
        properties: {
          level: { type: Type.STRING, enum: ["log", "warn", "error"] },
          message: { type: Type.STRING },
        },
      },
    },
  },
};

export async function POST(request: Request) {
  const startedAt = Date.now();
  let body: VerifyCodeRequestBody;
  try {
    body = (await request.json()) as VerifyCodeRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const primaryLanguage = body.primaryLanguage?.trim() || "plaintext";
  const executionModeType = body.executionModeType === "hidden" ? "hidden" : "visible";
  const originalFiles = (body.originalFiles ?? []).filter((f) => f.loaded !== false);
  const buggyFiles = (body.buggyFiles ?? []).filter((f) => f.loaded !== false);
  const candidateFiles = (body.candidateFiles ?? []).filter((f) => f.loaded !== false);
  const testFiles = (body.testFiles ?? []).filter((f) => f.loaded !== false);
  const bugManifest = body.bugManifest ?? [];
  const ticketSummary = body.ticketSummary ?? "";

  if (candidateFiles.length === 0) {
    return NextResponse.json(
      { error: "At least one hydrated candidateFile is required for verification." },
      { status: 400 }
    );
  }

  const modifiedPaths = getChangedFilePaths(buggyFiles, candidateFiles);
  const hasZeroEdits = modifiedPaths.length === 0;

  const buggyByPath = new Map(buggyFiles.map((f) => [f.path, f.content]));
  const candidateByPath = new Map(candidateFiles.map((f) => [f.path, f.content]));

  const diffFacts = modifiedPaths.map((filePath) => {
    const stats = computeLineDiffStats(
      buggyByPath.get(filePath) ?? "",
      candidateByPath.get(filePath) ?? ""
    );
    return {
      path: filePath,
      ...stats,
      before: buggyByPath.get(filePath) ?? "",
      after: candidateByPath.get(filePath) ?? "",
    };
  });

  const relevantOriginalSet = new Set([
    ...bugManifest.flatMap((b) => b.affectedFiles),
    ...modifiedPaths,
  ]);
  const compactOriginal = originalFiles
    .filter((f) => relevantOriginalSet.has(f.path))
    .slice(0, 4)
    .map((f) => `=== ORIGINAL: ${f.path} ===\n${truncateContextFile(f.content, 220)}`)
    .join("\n\n");

  const compactCandidate = candidateFiles
    .slice(0, 6)
    .map((f) => `=== CANDIDATE: ${f.path} ===\n${truncateContextFile(f.content, 400)}`)
    .join("\n\n");

  const testDossier =
    testFiles.length > 0
      ? testFiles.map((f) => `=== TEST: ${f.path} ===\n${f.content}`).join("\n\n")
      : "(No dedicated test file provided — generate and execute 3-4 smoke verification assertions derived strictly from the ticket acceptance criteria without revealing hidden test source code.)";

  const prompt = [
    `You are FaultLine's AI Polyglot Code Verifier executing static and symbolic verification for ${primaryLanguage.toUpperCase()}.`,
    `Verification Mode: ${executionModeType.toUpperCase()}`,
    `Ticket Summary: ${ticketSummary}`,
    `Deterministic Diff Facts: hasZeroEdits=${hasZeroEdits}, modifiedPaths=${JSON.stringify(modifiedPaths)}`,
    `Ground-Truth Bug Manifest (DO NOT leak exact fix line numbers in visible logs): ${JSON.stringify(bugManifest)}`,
    "",
    "STRICT VERIFICATION HONESTY RULES:",
    `1. Carefully check ${primaryLanguage} syntax, compilation validity, type/pointer/memory invariants, edge cases, and whether each bug in bugManifest is actually fixed by CANDIDATE.`,
    "2. If CANDIDATE introduces a syntax or compilation error, set `compileError` with realistic compiler diagnostics (file:line:col) and log it in `logs`.",
    "3. CRITICAL: If `hasZeroEdits` is true, tests covering the injected bug(s) MUST FAIL with realistic assertion failure output (expected vs. actual). NEVER falsely pass untouched buggy code.",
    "4. Produce realistic language-native console output in `logs` (e.g., assert failure traces, gcc/clang/pytest/go test/junit-style output).",
    "5. Provide a concise 1-sentence `verifierNote` summarizing what was verified (e.g., 'Symbolic check executed against C memory & bounds invariants').",
    "",
    diffFacts.length > 0
      ? `CANDIDATE DIFFS:\n${diffFacts.map((d) => `File ${d.path} (+${d.addedLines}/-${d.removedLines})`).join("\n")}`
      : "CANDIDATE DIFFS: NONE (identical to buggy starting baseline).",
    "",
    compactOriginal ? `ORIGINAL REFERENCE (affected files):\n${compactOriginal}\n` : "",
    `CANDIDATE SOURCE FILES:\n${compactCandidate}`,
    "",
    `TEST SUITE:\n${testDossier}`,
  ].join("\n");

  try {
    const { data, modelUsed } = await generateStructuredJson<GeminiVerifyPayload>({
      systemInstruction:
        "You are a strict, honest compiler and unit test verifier. Never hallucinate passing tests when a bug remains unresolved or unedited.",
      prompt,
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
      thinkingLevel: "LOW",
      signal: request.signal,
    });

    const durationMs = Math.max(1, Date.now() - startedAt);
    let passed = 0;
    let failed = 0;

    const normalizedSuites = (data.suites ?? []).map((suite) => {
      const tests = (suite.tests ?? []).map((tc) => ({
        name: tc.name,
        status: tc.status,
        durationMs: Math.max(1, Math.round(tc.durationMs || 8)),
        ...(tc.error ? { error: tc.error } : {}),
      }));

      // Honesty guard: never let untouched buggy code falsely pass 100% of hidden bug checks
      const adjustedTests =
        hasZeroEdits &&
        bugManifest.length > 0 &&
        executionModeType === "hidden" &&
        tests.length > 0 &&
        tests.every((t) => t.status === "passed")
          ? tests.map((t, idx) =>
              idx === 0
                ? {
                    ...t,
                    status: "failed" as const,
                    error: `Verification guard: no edits detected relative to buggy baseline — "${bugManifest[0].title}" remains unresolved.`,
                  }
                : t
            )
          : tests;

      const sPassed = adjustedTests.filter((t) => t.status === "passed").length;
      const sFailed = adjustedTests.length - sPassed;
      passed += sPassed;
      failed += sFailed;

      return {
        name: suite.name || `${primaryLanguage.toUpperCase()} Verification`,
        filePath: suite.filePath || testFiles[0]?.path || `${executionModeType}_verification`,
        tests: adjustedTests,
        passed: sPassed,
        failed: sFailed,
        durationMs: adjustedTests.reduce((sum, t) => sum + t.durationMs, 0),
      };
    });

    if (
      hasZeroEdits &&
      bugManifest.length > 0 &&
      normalizedSuites.length === 0 &&
      !data.compileError
    ) {
      failed = bugManifest.length;
      normalizedSuites.push({
        name: `${primaryLanguage.toUpperCase()} Bug Verification`,
        filePath: testFiles[0]?.path || `${executionModeType}_verification`,
        tests: bugManifest.map((bug) => ({
          name: `Resolves: ${bug.title}`,
          status: "failed" as const,
          durationMs: 12,
          error: `No source modifications detected in ${bug.affectedFiles.join(", ")}.`,
        })),
        passed: 0,
        failed: bugManifest.length,
        durationMs: 12 * bugManifest.length,
      });
    }

    const result: TestRunResult = {
      runId: `ai_verify_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      passed,
      failed,
      total: passed + failed,
      durationMs,
      suites: normalizedSuites,
      logs: (data.logs ?? []).map((entry) => ({
        level: entry.level,
        message: entry.message,
        timestamp: Date.now(),
      })),
      ...(data.compileError ? { compileError: data.compileError } : {}),
      engine: "ai_verifier",
      verifierNote: `${data.verifierNote} (${modelUsed})`,
    };

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if ((error instanceof Error && error.name === "AbortError") || request.signal.aborted) {
      return NextResponse.json({ error: "Verification canceled." }, { status: 499 });
    }
    if (error instanceof GeminiClientError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    const message = error instanceof Error ? error.message : "Verification request failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
