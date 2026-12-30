import { Type } from "@google/genai";
import { NextResponse } from "next/server";
import ts from "typescript";
import { GeminiClientError, generateStructuredJson } from "@/lib/geminiClient";
import { applySurgicalPatches, truncateContextFile, type FilePatch } from "@/lib/patchUtils";
import {
  computePrimaryLanguage,
  countLines,
  formatLanguageDisplay,
  isJsTsAssessment,
  isJsTsExtension,
} from "@/lib/utils";
import type {
  BugConfig,
  BugManifestItem,
  IncidentTicket,
  InjectedAssessment,
  RepoFile,
  Repository,
} from "@/types/assessment";

export const maxDuration = 60;

interface InjectRequestBody {
  repository?: Repository;
  bugConfig?: BugConfig;
  repoTreeSummary?: string[];
}

interface GeminiInjectPatchPayload {
  patches: FilePatch[];
  ticket: {
    id: string;
    title: string;
    severity: "P1 Critical" | "P2 High" | "P3 Medium";
    reportedBy: string;
    environment: string;
    summary: string;
    reproductionSteps: string[];
    expectedBehavior: string;
    actualBehavior: string;
    acceptanceCriteria: string[];
    progressiveHints: string[];
  };
  hiddenTest: {
    path: string;
    content: string;
  };
  bugManifest: BugManifestItem[];
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ["patches", "ticket", "hiddenTest", "bugManifest"],
  properties: {
    patches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["path", "originalSnippet", "replacementSnippet"],
        properties: {
          path: { type: Type.STRING },
          originalSnippet: { type: Type.STRING },
          replacementSnippet: { type: Type.STRING },
        },
      },
    },
    ticket: {
      type: Type.OBJECT,
      required: [
        "id",
        "title",
        "severity",
        "reportedBy",
        "environment",
        "summary",
        "reproductionSteps",
        "expectedBehavior",
        "actualBehavior",
        "acceptanceCriteria",
        "progressiveHints",
      ],
      properties: {
        id: { type: Type.STRING },
        title: { type: Type.STRING },
        severity: {
          type: Type.STRING,
          enum: ["P1 Critical", "P2 High", "P3 Medium"],
        },
        reportedBy: { type: Type.STRING },
        environment: { type: Type.STRING },
        summary: { type: Type.STRING },
        reproductionSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
        expectedBehavior: { type: Type.STRING },
        actualBehavior: { type: Type.STRING },
        acceptanceCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
        progressiveHints: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
    hiddenTest: {
      type: Type.OBJECT,
      required: ["path", "content"],
      properties: {
        path: { type: Type.STRING },
        content: { type: Type.STRING },
      },
    },
    bugManifest: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: [
          "id",
          "title",
          "category",
          "affectedFiles",
          "rootCause",
          "intendedOriginalBehavior",
          "optimalSolutionNotes",
        ],
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          category: { type: Type.STRING },
          affectedFiles: { type: Type.ARRAY, items: { type: Type.STRING } },
          rootCause: { type: Type.STRING },
          intendedOriginalBehavior: { type: Type.STRING },
          optimalSolutionNotes: { type: Type.STRING },
        },
      },
    },
  },
};

function checkJsTsSyntax(filePath: string, content: string): string | null {
  if (!isJsTsExtension(filePath)) return null;

  const result = ts.transpileModule(content, {
    fileName: filePath,
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
      isolatedModules: true,
    },
  });

  const errors = (result.diagnostics ?? []).filter(
    (d) => d.category === ts.DiagnosticCategory.Error
  );
  if (errors.length === 0) return null;

  return errors
    .map((diag) => {
      const msg = ts.flattenDiagnosticMessageText(diag.messageText, "\n");
      if (diag.file && typeof diag.start === "number") {
        const { line, character } = diag.file.getLineAndCharacterOfPosition(diag.start);
        return `${filePath}:${line + 1}:${character + 1} - ${msg}`;
      }
      return `${filePath} - ${msg}`;
    })
    .join("; ");
}

function getHiddenTestGuidance(primaryLanguage: string): {
  defaultPath: string;
  instruction: string;
} {
  switch (primaryLanguage) {
    case "c":
      return {
        defaultPath: "tests/hidden_faultline_verify.c",
        instruction:
          "Author a concise C <assert.h> test harness (3-5 focused assertions) failing on patched code and passing on clean code.",
      };
    case "cpp":
      return {
        defaultPath: "tests/hidden_faultline_verify.cpp",
        instruction:
          "Author a concise C++ <cassert> test harness (3-5 focused assertions) failing on patched code and passing on clean code.",
      };
    case "python":
      return {
        defaultPath: "tests/test_hidden_faultline_verify.py",
        instruction:
          "Author a concise pytest suite (3-5 focused assertions) failing on patched code and passing on clean code.",
      };
    case "java":
      return {
        defaultPath: "src/test/HiddenFaultLineVerifyTest.java",
        instruction:
          "Author a concise JUnit 5 test class (3-5 focused assertions) failing on patched code and passing on clean code.",
      };
    case "go":
      return {
        defaultPath: "hidden_faultline_verify_test.go",
        instruction:
          "Author a concise Go `testing` file (3-5 focused assertions) failing on patched code and passing on clean code.",
      };
    case "rust":
      return {
        defaultPath: "tests/hidden_faultline_verify.rs",
        instruction:
          "Author a concise Rust `#[test]` file (3-5 focused assertions) failing on patched code and passing on clean code.",
      };
    default:
      return {
        defaultPath: "src/__tests__/hidden_faultline_verify.test.ts",
        instruction:
          "Author a concise Vitest suite (3-5 focused assertions) importing ONLY from `vitest` and relative repository paths, failing on patched code and passing on clean code.",
      };
  }
}

function normalizeHints(hints: string[]): [string, string, string] {
  const cleaned = hints.map((h) => h.trim()).filter(Boolean);
  return [
    cleaned[0] ?? "Trace how inputs propagate through the targeted modules.",
    cleaned[1] ?? "Compare boundary checks and state updates across dependent functions.",
    cleaned[2] ?? "Inspect the exact invariants enforced inside the modified source files.",
  ];
}

function buildPrompt(
  repository: Repository,
  bugConfig: BugConfig,
  hydratedFiles: RepoFile[],
  primaryLanguage: string,
  repoTreeSummary: string[],
  retryReason?: string
): string {
  const targetSet = new Set(bugConfig.targetFilePaths);
  const langLabel = formatLanguageDisplay(primaryLanguage);
  const testGuide = getHiddenTestGuidance(primaryLanguage);

  const targetFiles = hydratedFiles.filter((file) => targetSet.has(file.path));
  const contextFiles = hydratedFiles
    .filter((file) => !targetSet.has(file.path))
    .slice(0, 3);

  const targetBlock = targetFiles
    .map(
      (file) =>
        `=== TARGET: ${file.path} ===\n${truncateContextFile(file.content, 600)}`
    )
    .join("\n\n");

  const contextBlock =
    contextFiles.length > 0
      ? `CONNECTED CONTEXT (read-only, truncated):\n${contextFiles
          .map(
            (file) =>
              `=== CONTEXT: ${file.path} ===\n${truncateContextFile(file.content, 220)}`
          )
          .join("\n\n")}\n`
      : "";

  const crossFileRule =
    bugConfig.crossFilePropagation && bugConfig.targetFilePaths.length >= 2
      ? "MANDATORY: Patches MUST modify at least 2 distinct files from Allowed Target Files."
      : "Keep all patches strictly inside Allowed Target Files.";

  const customFocus = bugConfig.customInstructions.trim()
    ? `Recruiter focus: ${bugConfig.customInstructions.trim()}`
    : "";

  const treeSection =
    repoTreeSummary.length > 0
      ? `REPO TREE (max 60 paths):\n${repoTreeSummary.slice(0, 60).join("\n")}\n`
      : "";

  return [
    "You are FaultLine, a principal reliability engineer injecting surgical semantic bugs into real repositories.",
    retryReason ? `RETRY NOTICE: Previous attempt failed (${retryReason}). Copy exact verbatim lines into originalSnippet.` : "",
    `Repository: ${repository.name} (${repository.domainTag}) | Language: ${langLabel}`,
    `Category: ${bugConfig.category} | Difficulty: ${bugConfig.difficulty} | Exact Bug Count: ${bugConfig.bugCount}`,
    `Allowed Target Files: ${bugConfig.targetFilePaths.join(", ")}`,
    crossFileRule,
    customFocus,
    "",
    "STRICT SURGICAL PATCH RULES:",
    `1. Return 1-4 compact surgical hunks per bug in \`patches\` (${bugConfig.bugCount} semantic bug(s) total). NEVER rewrite whole files.`,
    "2. Each `originalSnippet` MUST be 3-25 exact verbatim lines copied directly from its TARGET file.",
    `3. Each \`replacementSnippet\` must remain valid ${langLabel} with zero syntax errors, missing imports, infinite loops, or spoiler comments (no TODO/BUG/FIXME).`,
    "4. `ticket`: Jira-style incident describing observable symptoms, repro steps, expected vs actual, and acceptance criteria ONLY (never reveal buggy lines).",
    "5. `ticket.progressiveHints`: Exactly 3 progressively specific hints.",
    `6. \`hiddenTest\`: ${testGuide.instruction}`,
    "7. `bugManifest`: Ground-truth root cause notes hidden from candidate.",
    "",
    treeSection,
    targetBlock,
    "",
    contextBlock,
  ]
    .filter(Boolean)
    .join("\n");
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export async function POST(request: Request) {
  let body: InjectRequestBody;
  try {
    body = (await request.json()) as InjectRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const repository = body.repository;
  const bugConfig = body.bugConfig;
  const repoTreeSummary = Array.isArray(body.repoTreeSummary)
    ? body.repoTreeSummary.slice(0, 60)
    : [];

  if (
    !repository ||
    !Array.isArray(repository.files) ||
    repository.files.length === 0 ||
    !bugConfig ||
    !Array.isArray(bugConfig.targetFilePaths) ||
    bugConfig.targetFilePaths.length === 0
  ) {
    return NextResponse.json(
      { error: "Valid repository files and at least one targetFilePath are required." },
      { status: 400 }
    );
  }

  const hydratedFiles = repository.files.filter((file) => file.loaded !== false);
  if (hydratedFiles.length === 0) {
    return NextResponse.json(
      { error: "No hydrated source files were supplied for bug injection." },
      { status: 400 }
    );
  }

  const primaryLanguage =
    repository.primaryLanguage && repository.primaryLanguage !== "plaintext"
      ? repository.primaryLanguage
      : computePrimaryLanguage(bugConfig.targetFilePaths);
  const executionMode = isJsTsAssessment(bugConfig.targetFilePaths, hydratedFiles)
    ? "vitest_worker"
    : "ai_verifier";
  const testGuide = getHiddenTestGuidance(primaryLanguage);

  const originalFiles: RepoFile[] = repository.files.map((file) => ({ ...file }));
  const targetSet = new Set(bugConfig.targetFilePaths);
  const originalByPath = new Map(originalFiles.map((f) => [f.path, f]));

  try {
    let lastRetryReason: string | undefined;
    let parsed: GeminiInjectPatchPayload | null = null;
    let modelUsed = "";
    let buggyFiles: RepoFile[] = originalFiles;
    let mutatedPaths: string[] = [];
    let failedPatchReasons: string[] = [];

    for (let patchAttempt = 0; patchAttempt < 2; patchAttempt++) {
      const result = await generateStructuredJson<GeminiInjectPatchPayload>({
        prompt: buildPrompt(
          repository,
          bugConfig,
          hydratedFiles,
          primaryLanguage,
          repoTreeSummary,
          lastRetryReason
        ),
        responseSchema: RESPONSE_SCHEMA,
        temperature: patchAttempt === 0 ? 0.35 : 0.2,
        thinkingLevel: "LOW",
        signal: request.signal,
      });

      parsed = result.data;
      modelUsed = result.modelUsed;

      const scopedPatches = (parsed.patches ?? []).filter(
        (patch) =>
          patch &&
          typeof patch.path === "string" &&
          targetSet.has(patch.path) &&
          originalByPath.has(patch.path)
      );

      const applied = applySurgicalPatches(originalFiles, scopedPatches);
      const actuallyChanged = applied.appliedPaths.filter((filePath) => {
        const orig = originalByPath.get(filePath)?.content.trim() ?? "";
        const next = applied.updatedFiles.find((f) => f.path === filePath)?.content.trim() ?? "";
        return next !== orig;
      });

      if (actuallyChanged.length > 0) {
        buggyFiles = applied.updatedFiles;
        mutatedPaths = actuallyChanged;
        failedPatchReasons = applied.failedPatches.map((f) => `${f.path}: ${f.reason}`);
        break;
      }

      failedPatchReasons = applied.failedPatches.map((f) => `${f.path}: ${f.reason}`);
      lastRetryReason =
        failedPatchReasons[0] ?? "none of the returned patches matched target files";
    }

    if (!parsed || mutatedPaths.length === 0) {
      return NextResponse.json(
        {
          error:
            "Surgical patch injection failed to match target source lines. Retry or switch to Instant Demo mode.",
          details: failedPatchReasons,
        },
        { status: 422 }
      );
    }

    const syntaxErrors: string[] = [];
    for (const filePath of mutatedPaths) {
      const updated = buggyFiles.find((f) => f.path === filePath);
      if (updated) {
        const diag = checkJsTsSyntax(filePath, updated.content);
        if (diag) syntaxErrors.push(diag);
      }
    }

    const hiddenTestPath = parsed.hiddenTest?.path?.trim() || testGuide.defaultPath;
    const hiddenTestContent = parsed.hiddenTest?.content ?? "";
    const hiddenSyntaxErr = checkJsTsSyntax(hiddenTestPath, hiddenTestContent);
    if (hiddenSyntaxErr) {
      syntaxErrors.push(hiddenSyntaxErr);
    }

    if (syntaxErrors.length > 0) {
      return NextResponse.json(
        {
          error: `Patched code failed JS/TS syntax validation: ${syntaxErrors[0]}`,
          details: syntaxErrors,
        },
        { status: 502 }
      );
    }

    const ticket: IncidentTicket = {
      id: parsed.ticket.id,
      title: parsed.ticket.title,
      severity: parsed.ticket.severity,
      reportedBy: parsed.ticket.reportedBy,
      environment: parsed.ticket.environment,
      summary: parsed.ticket.summary,
      reproductionSteps: parsed.ticket.reproductionSteps ?? [],
      expectedBehavior: parsed.ticket.expectedBehavior,
      actualBehavior: parsed.ticket.actualBehavior,
      acceptanceCriteria: parsed.ticket.acceptanceCriteria ?? [],
      progressiveHints: normalizeHints(parsed.ticket.progressiveHints ?? []),
    };

    const bugManifest: BugManifestItem[] = (parsed.bugManifest ?? []).map((item, idx) => ({
      id: item.id || `bug-${idx + 1}`,
      title: item.title,
      category: bugConfig.category,
      affectedFiles: Array.isArray(item.affectedFiles) ? item.affectedFiles : [],
      rootCause: item.rootCause,
      intendedOriginalBehavior: item.intendedOriginalBehavior,
      optimalSolutionNotes: item.optimalSolutionNotes,
    }));

    const normalizedHiddenContent = hiddenTestContent.endsWith("\n")
      ? hiddenTestContent
      : `${hiddenTestContent}\n`;

    const normalizedBuggyFiles = buggyFiles.map((file) =>
      mutatedPaths.includes(file.path)
        ? { ...file, lineCount: countLines(file.content.trimEnd()), loaded: true }
        : file
    );

    const assessment: InjectedAssessment = {
      id: `live-${repository.id}-${Date.now()}`,
      createdAt: new Date().toISOString(),
      repositoryId: repository.id,
      sourceMode: "live_ai",
      executionMode,
      primaryLanguage,
      modelUsed,
      originalFiles,
      buggyFiles: normalizedBuggyFiles,
      mutatedPaths,
      ticket,
      hiddenTest: {
        path: hiddenTestPath,
        content: normalizedHiddenContent,
      },
      bugManifest,
    };

    return NextResponse.json(assessment, { status: 200 });
  } catch (error) {
    if (isAbortError(error) || request.signal.aborted) {
      return NextResponse.json({ error: "Injection canceled." }, { status: 499 });
    }
    if (error instanceof GeminiClientError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    const message =
      error instanceof Error ? error.message : "Unexpected error calling Gemini API.";
    return NextResponse.json(
      { error: `Bug injection failed: ${message}` },
      { status: 502 }
    );
  }
}
