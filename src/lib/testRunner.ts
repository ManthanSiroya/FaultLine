import type {
  BugManifestItem,
  HiddenTestFile,
  InjectedAssessment,
  RepoFile,
  TestRunResult,
} from "@/types/assessment";
import { isTestFilePath } from "@/lib/utils";

const EXECUTION_TIMEOUT_MS = 5000;

function generateRunId(): string {
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildFilesRecord(files: RepoFile[], extra?: HiddenTestFile): Record<string, string> {
  const record: Record<string, string> = {};
  for (const file of files) {
    if (file.loaded === false) continue;
    record[file.path] = file.content;
  }
  if (extra) {
    record[extra.path] = extra.content;
  }
  return record;
}

function runWorker(
  filesRecord: Record<string, string>,
  testPaths: string[]
): Promise<TestRunResult> {
  const runId = generateRunId();

  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return Promise.resolve({
      runId,
      passed: 0,
      failed: 0,
      total: 0,
      durationMs: 0,
      suites: [],
      logs: [],
      compileError: "Web Worker test execution is only available in the browser.",
      engine: "vitest_worker",
    });
  }

  if (testPaths.length === 0) {
    return Promise.resolve({
      runId,
      passed: 0,
      failed: 0,
      total: 0,
      durationMs: 0,
      suites: [],
      logs: [],
      compileError: "No test files were found in the active repository.",
      engine: "vitest_worker",
    });
  }

  return new Promise<TestRunResult>((resolve) => {
    let settled = false;
    let worker: Worker | null = null;

    const finish = (result: TestRunResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (worker) {
        worker.terminate();
        worker = null;
      }
      resolve({
        ...result,
        engine: "vitest_worker",
      });
    };

    const timeoutId = window.setTimeout(() => {
      finish({
        runId,
        passed: 0,
        failed: 0,
        total: 0,
        durationMs: EXECUTION_TIMEOUT_MS,
        suites: [],
        logs: [],
        compileError: "Execution timed out (possible infinite loop)",
      });
    }, EXECUTION_TIMEOUT_MS);

    try {
      worker = new Worker(new URL("../workers/tsTestWorker.ts", import.meta.url));
      worker.onmessage = (event: MessageEvent<TestRunResult>) => {
        finish(event.data);
      };
      worker.onerror = (event) => {
        finish({
          runId,
          passed: 0,
          failed: 0,
          total: 0,
          durationMs: 0,
          suites: [],
          logs: [],
          compileError: event.message || "Worker runtime error during test execution.",
        });
      };
      worker.postMessage({
        runId,
        files: filesRecord,
        testPaths,
      });
    } catch (error) {
      finish({
        runId,
        passed: 0,
        failed: 0,
        total: 0,
        durationMs: 0,
        suites: [],
        logs: [],
        compileError:
          error instanceof Error
            ? `Failed to initialize test runner worker: ${error.message}`
            : "Failed to initialize test runner worker.",
      });
    }
  });
}

export function runTestSuite(
  files: RepoFile[],
  testPaths: string[]
): Promise<TestRunResult> {
  return runWorker(buildFilesRecord(files), testPaths);
}

export function runHiddenVerification(
  files: RepoFile[],
  hiddenTest: HiddenTestFile
): Promise<TestRunResult> {
  return runWorker(buildFilesRecord(files, hiddenTest), [hiddenTest.path]);
}

export interface AiVerificationParams {
  primaryLanguage: string;
  executionModeType: "visible" | "hidden";
  originalFiles: RepoFile[];
  buggyFiles: RepoFile[];
  candidateFiles: RepoFile[];
  testFiles: RepoFile[];
  bugManifest: BugManifestItem[];
  ticketSummary: string;
}

export async function runAiVerification(
  params: AiVerificationParams
): Promise<TestRunResult> {
  const runId = generateRunId();

  try {
    const response = await fetch("/api/verify-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        primaryLanguage: params.primaryLanguage,
        executionModeType: params.executionModeType,
        originalFiles: params.originalFiles.filter((f) => f.loaded !== false),
        buggyFiles: params.buggyFiles.filter((f) => f.loaded !== false),
        candidateFiles: params.candidateFiles.filter((f) => f.loaded !== false),
        testFiles: params.testFiles.filter((f) => f.loaded !== false),
        bugManifest: params.bugManifest,
        ticketSummary: params.ticketSummary,
      }),
    });

    const payload = (await response.json()) as TestRunResult & { error?: string };
    if (!response.ok) {
      return {
        runId,
        passed: 0,
        failed: 0,
        total: 0,
        durationMs: 0,
        suites: [],
        logs: [
          {
            level: "error",
            message: payload.error ?? `AI verifier returned HTTP ${response.status}.`,
            timestamp: Date.now(),
          },
        ],
        compileError: payload.error ?? `AI verifier returned HTTP ${response.status}.`,
        engine: "ai_verifier",
      };
    }

    return {
      ...payload,
      engine: "ai_verifier",
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Network error contacting AI polyglot verifier.";
    return {
      runId,
      passed: 0,
      failed: 0,
      total: 0,
      durationMs: 0,
      suites: [],
      logs: [{ level: "error", message, timestamp: Date.now() }],
      compileError: message,
      engine: "ai_verifier",
    };
  }
}

export function dispatchVisibleTests(
  assessment: InjectedAssessment | null,
  candidateFiles: RepoFile[]
): Promise<TestRunResult> {
  const hydratedVisibleTests = candidateFiles.filter(
    (f) => f.loaded !== false && isTestFilePath(f.path)
  );

  if (assessment?.executionMode === "ai_verifier") {
    return runAiVerification({
      primaryLanguage: assessment.primaryLanguage ?? "plaintext",
      executionModeType: "visible",
      originalFiles: assessment.originalFiles,
      buggyFiles: assessment.buggyFiles,
      candidateFiles,
      testFiles: hydratedVisibleTests,
      bugManifest: assessment.bugManifest,
      ticketSummary: assessment.ticket.summary,
    });
  }

  return runTestSuite(
    candidateFiles,
    hydratedVisibleTests.map((f) => f.path)
  );
}

export function dispatchHiddenTests(
  assessment: InjectedAssessment,
  candidateFiles: RepoFile[]
): Promise<TestRunResult> {
  if (assessment.executionMode === "ai_verifier") {
    return runAiVerification({
      primaryLanguage: assessment.primaryLanguage ?? "plaintext",
      executionModeType: "hidden",
      originalFiles: assessment.originalFiles,
      buggyFiles: assessment.buggyFiles,
      candidateFiles,
      testFiles: [
        {
          path: assessment.hiddenTest.path,
          content: assessment.hiddenTest.content,
          language: assessment.primaryLanguage ?? "plaintext",
          lineCount: assessment.hiddenTest.content.split(/\r?\n/).length,
          loaded: true,
        },
      ],
      bugManifest: assessment.bugManifest,
      ticketSummary: assessment.ticket.summary,
    });
  }

  return runHiddenVerification(candidateFiles, assessment.hiddenTest);
}
