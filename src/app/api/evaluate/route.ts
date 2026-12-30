import { Type } from "@google/genai";
import { NextResponse } from "next/server";
import ts from "typescript";
import { analyzeSubmissionSignals } from "@/lib/diffUtils";
import { GeminiClientError, generateStructuredJson } from "@/lib/geminiClient";
import { applySurgicalPatches, truncateContextFile } from "@/lib/patchUtils";
import { formatLanguageDisplay, isJsTsExtension } from "@/lib/utils";
import type {
  BugConfig,
  CandidateTelemetry,
  DebuggingProfile,
  EvaluationReport,
  FileVerdict,
  HiringSignal,
  InjectedAssessment,
  OptimalFileRef,
  RepoFile,
  Repository,
  RubricMetric,
} from "@/types/assessment";

export const maxDuration = 60;

interface EvaluateRequestBody {
  repository?: Repository;
  bugConfig?: BugConfig;
  injectedAssessment?: InjectedAssessment;
  candidateFiles?: RepoFile[];
  telemetry?: CandidateTelemetry;
}

interface OptimalPatchEntry {
  path: string;
  originalSnippet: string;
  replacementSnippet: string;
  rationale: string;
}

interface GeminiEvaluatePayload {
  overallScore: number;
  hiringSignal: HiringSignal;
  executiveSummary: string;
  rubric: RubricMetric[];
  approaches: EvaluationReport["approaches"];
  optimalPatches: OptimalPatchEntry[];
  fileVerdicts: FileVerdict[];
  debuggingProfile: DebuggingProfile;
  followUpQuestions: EvaluationReport["followUpQuestions"];
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: [
    "overallScore",
    "hiringSignal",
    "executiveSummary",
    "rubric",
    "approaches",
    "optimalPatches",
    "fileVerdicts",
    "debuggingProfile",
    "followUpQuestions",
  ],
  properties: {
    overallScore: { type: Type.INTEGER },
    hiringSignal: {
      type: Type.STRING,
      enum: ["strong_match", "solid_fix", "partial_fix", "needs_review"],
    },
    executiveSummary: { type: Type.STRING },
    rubric: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["key", "label", "score", "summary", "evidence"],
        properties: {
          key: {
            type: Type.STRING,
            enum: ["root_cause", "blast_radius", "edge_cases", "maintainability"],
          },
          label: { type: Type.STRING },
          score: { type: Type.INTEGER },
          summary: { type: Type.STRING },
          evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
    approaches: {
      type: Type.OBJECT,
      required: ["candidate", "actual", "optimal"],
      properties: {
        candidate: {
          type: Type.OBJECT,
          required: ["headline", "strategySummary", "strengths", "gaps"],
          properties: {
            headline: { type: Type.STRING },
            strategySummary: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
        actual: {
          type: Type.OBJECT,
          required: ["headline", "approachSummary", "strengths", "fragilities"],
          properties: {
            headline: { type: Type.STRING },
            approachSummary: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            fragilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
        optimal: {
          type: Type.OBJECT,
          required: ["headline", "architectureSummary", "improvements", "whyItScales"],
          properties: {
            headline: { type: Type.STRING },
            architectureSummary: { type: Type.STRING },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            whyItScales: { type: Type.STRING },
          },
        },
      },
    },
    optimalPatches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["path", "originalSnippet", "replacementSnippet", "rationale"],
        properties: {
          path: { type: Type.STRING },
          originalSnippet: { type: Type.STRING },
          replacementSnippet: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
      },
    },
    fileVerdicts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["path", "status", "addedLines", "removedLines", "changedLines", "summary"],
        properties: {
          path: { type: Type.STRING },
          status: {
            type: Type.STRING,
            enum: ["fixed", "partial", "unaddressed", "extra_edit"],
          },
          addedLines: { type: Type.INTEGER },
          removedLines: { type: Type.INTEGER },
          changedLines: { type: Type.INTEGER },
          summary: { type: Type.STRING },
        },
      },
    },
    debuggingProfile: {
      type: Type.OBJECT,
      required: ["persona", "insight"],
      properties: {
        persona: {
          type: Type.STRING,
          enum: [
            "Methodical Investigator",
            "Test-Driven Debugger",
            "Rapid Surgical Patcher",
            "Trial-and-Error Explorer",
            "Unattempted Submission",
          ],
        },
        insight: { type: Type.STRING },
      },
    },
    followUpQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["id", "question", "rationale"],
        properties: {
          id: { type: Type.STRING },
          anchorFile: { type: Type.STRING },
          question: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
      },
    },
  },
};

function hasValidJsTsSyntax(filePath: string, content: string): boolean {
  if (!isJsTsExtension(filePath)) return true;
  const output = ts.transpileModule(content, {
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
  return !(output.diagnostics ?? []).some((d) => d.category === ts.DiagnosticCategory.Error);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export async function POST(request: Request) {
  let body: EvaluateRequestBody;
  try {
    body = (await request.json()) as EvaluateRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const { repository, bugConfig, injectedAssessment, candidateFiles, telemetry } = body;
  if (
    !repository ||
    !bugConfig ||
    !injectedAssessment ||
    !Array.isArray(candidateFiles) ||
    !telemetry
  ) {
    return NextResponse.json(
      {
        error:
          "repository, bugConfig, injectedAssessment, candidateFiles, and telemetry are required.",
      },
      { status: 400 }
    );
  }

  const loadedOriginal = injectedAssessment.originalFiles.filter((f) => f.loaded !== false);
  const loadedBuggy = injectedAssessment.buggyFiles.filter((f) => f.loaded !== false);
  const loadedCandidate = candidateFiles.filter((f) => f.loaded !== false);

  const signals = analyzeSubmissionSignals(injectedAssessment, loadedCandidate, telemetry);
  const hintPenaltyApplied = Math.min(12, (telemetry.hintsRevealed?.length ?? 0) * 4);

  const relevantPaths = Array.from(
    new Set([...injectedAssessment.mutatedPaths, ...signals.candidateModifiedPaths])
  );
  const originalMap = new Map(loadedOriginal.map((f) => [f.path, f.content]));
  const buggyMap = new Map(loadedBuggy.map((f) => [f.path, f.content]));
  const candidateMap = new Map(loadedCandidate.map((f) => [f.path, f.content]));

  const primaryLanguage =
    injectedAssessment.primaryLanguage ?? repository.primaryLanguage ?? "typescript";
  const langLabel = formatLanguageDisplay(primaryLanguage);

  const fileDossier = relevantPaths
    .filter((path) => originalMap.has(path) || buggyMap.has(path) || candidateMap.has(path))
    .map((path) =>
      [
        `=== FILE: ${path} ===`,
        `--- ORIGINAL ---\n${truncateContextFile(originalMap.get(path) ?? "(absent)", 450)}`,
        `--- BUGGY ---\n${truncateContextFile(buggyMap.get(path) ?? "(absent)", 450)}`,
        `--- CANDIDATE ---\n${truncateContextFile(candidateMap.get(path) ?? "(absent)", 450)}`,
      ].join("\n\n")
    )
    .join("\n\n");

  const condensedTelemetry = {
    elapsedSeconds: telemetry.elapsedSeconds,
    timeLimitSeconds: telemetry.timeLimitSeconds,
    timeToFirstEditSeconds: telemetry.timeToFirstEditSeconds,
    filesInspectedBeforeFirstEdit: telemetry.filesInspectedBeforeFirstEdit,
    hintsRevealed: telemetry.hintsRevealed,
    visibleTestRuns: telemetry.testRuns.filter((r) => r.kind === "visible").length,
    recentEvents: telemetry.timelineEvents.slice(-25).map((e) => ({
      type: e.type,
      t: e.elapsedSeconds,
      path: e.path,
      detail: e.detail,
    })),
    finalVisible: telemetry.finalVisibleTestResult
      ? {
          passed: telemetry.finalVisibleTestResult.passed,
          failed: telemetry.finalVisibleTestResult.failed,
          total: telemetry.finalVisibleTestResult.total,
          compileError: telemetry.finalVisibleTestResult.compileError,
          engine: telemetry.finalVisibleTestResult.engine,
        }
      : null,
    finalHidden: telemetry.finalHiddenTestResult
      ? {
          passed: telemetry.finalHiddenTestResult.passed,
          failed: telemetry.finalHiddenTestResult.failed,
          total: telemetry.finalHiddenTestResult.total,
          compileError: telemetry.finalHiddenTestResult.compileError,
          engine: telemetry.finalHiddenTestResult.engine,
        }
      : null,
  };

  const prompt = [
    "You are FaultLine's Principal Staff Engineer Evaluator producing a concise, evidence-grounded 3-way evaluation report.",
    `Repository: ${repository.name} (${repository.domainTag}) | Language: ${langLabel}`,
    `Ticket: ${injectedAssessment.ticket.id} — ${injectedAssessment.ticket.title}`,
    `Difficulty: ${bugConfig.difficulty} | Category: ${bugConfig.category}`,
    `Bug Manifest: ${JSON.stringify(injectedAssessment.bugManifest)}`,
    `Deterministic Signals (AUTHORITATIVE): ${JSON.stringify(signals)}`,
    `Condensed Telemetry: ${JSON.stringify(condensedTelemetry)}`,
    `Hint Penalty Calibration: -${hintPenaltyApplied} pts (${telemetry.hintsRevealed.length} hints revealed)`,
    "",
    "STRICT EVALUATION RULES:",
    "1. Anchor scores strictly in actual test pass rates, diff blast radius, and code quality.",
    "2. If signals.hasZeroEdits is true OR (finalHidden.total > 0 && finalHidden.passed === 0), overallScore MUST be below 35 and hiringSignal MUST be 'needs_review'.",
    "3. Deduct 4 points per revealed hint (capped at -12) from overallScore.",
    "4. hiringSignal: 85+ 'strong_match', 68-84 'solid_fix', 40-67 'partial_fix', <40 'needs_review'.",
    "5. Provide exactly 4 rubric items (root_cause, blast_radius, edge_cases, maintainability), 2 evidence bullets each.",
    `6. In \`optimalPatches\`, return compact surgical search-and-replace patches against the ORIGINAL clean files for each mutated target path (${injectedAssessment.mutatedPaths.join(", ")}) to harden edge cases, readability, and invariants in ${langLabel}. NEVER rewrite whole files; copy exact verbatim lines into originalSnippet.`,
    "7. Provide exactly 3 code-anchored recruiter followUpQuestions.",
    "8. Keep `executiveSummary` to 2 crisp sentences.",
    "",
    "3-WAY FILE DOSSIER:",
    fileDossier,
  ].join("\n");

  try {
    const { data: parsed, modelUsed } = await generateStructuredJson<GeminiEvaluatePayload>({
      prompt,
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.25,
      thinkingLevel: "LOW",
      signal: request.signal,
    });

    const visiblePassed = telemetry.finalVisibleTestResult?.passed ?? 0;
    const visibleTotal = telemetry.finalVisibleTestResult?.total ?? 0;
    const hiddenPassed = telemetry.finalHiddenTestResult?.passed ?? 0;
    const hiddenTotal = telemetry.finalHiddenTestResult?.total ?? 0;

    let overallScore = clamp(parsed.overallScore);
    let hiringSignal: HiringSignal = parsed.hiringSignal;
    if (signals.hasZeroEdits || (hiddenTotal > 0 && hiddenPassed === 0)) {
      overallScore = Math.min(overallScore, 34);
      hiringSignal = "needs_review";
    }

    // Apply surgical optimalPatches onto originalFiles per file with clean fallback
    const patchesByPath = new Map<string, OptimalPatchEntry[]>();
    for (const patch of parsed.optimalPatches ?? []) {
      if (!patch?.path || typeof patch.originalSnippet !== "string") continue;
      const list = patchesByPath.get(patch.path) ?? [];
      list.push(patch);
      patchesByPath.set(patch.path, list);
    }

    const optimalFiles: OptimalFileRef[] = injectedAssessment.mutatedPaths.map((path) => {
      const originalFile = loadedOriginal.find((f) => f.path === path);
      const fallbackContent = originalMap.get(path) ?? buggyMap.get(path) ?? "";
      const filePatches = patchesByPath.get(path) ?? [];
      const combinedRationale =
        filePatches
          .map((p) => p.rationale?.trim())
          .filter(Boolean)
          .join(" ") || "Clean baseline reference with defensive edge-case guidance.";

      if (!originalFile || filePatches.length === 0) {
        return { path, content: fallbackContent, rationale: combinedRationale };
      }

      const applied = applySurgicalPatches([originalFile], filePatches);
      const patchedFile = applied.updatedFiles[0];
      const appliedCleanly =
        applied.appliedPaths.includes(path) &&
        patchedFile &&
        hasValidJsTsSyntax(path, patchedFile.content);

      return {
        path,
        content: appliedCleanly ? patchedFile.content : fallbackContent,
        rationale: combinedRationale,
      };
    });

    const verdictByPath = new Map((parsed.fileVerdicts ?? []).map((v) => [v.path, v]));
    const fileVerdicts: FileVerdict[] = relevantPaths.map((path) => {
      const stats = signals.fileDiffs[path] ?? {
        addedLines: 0,
        removedLines: 0,
        changedLines: 0,
      };
      const aiVerdict = verdictByPath.get(path);
      const isTarget = injectedAssessment.mutatedPaths.includes(path);
      const fallbackStatus = !isTarget
        ? "extra_edit"
        : !signals.candidateModifiedPaths.includes(path)
          ? "unaddressed"
          : signals.hiddenPassRate === 1 && signals.visiblePassRate === 1
            ? "fixed"
            : "partial";

      return {
        path,
        status: aiVerdict?.status ?? fallbackStatus,
        ...stats,
        summary: aiVerdict?.summary || "Evaluated against baseline and hidden verification.",
      };
    });

    const report: EvaluationReport = {
      id: `eval-live-${Date.now()}`,
      assessmentId: injectedAssessment.id,
      repositoryId: repository.id,
      ticketId: injectedAssessment.ticket.id,
      evaluatedAt: new Date().toISOString(),
      sourceMode: "live_ai",
      modelUsed,
      overallScore,
      hiringSignal,
      executiveSummary: parsed.executiveSummary,
      hintPenaltyApplied,
      visibleTestsPassed: visiblePassed,
      visibleTestsTotal: visibleTotal,
      hiddenTestsPassed: hiddenPassed,
      hiddenTestsTotal: hiddenTotal,
      rubric: (parsed.rubric ?? []).map((item) => ({
        ...item,
        score: clamp(item.score),
      })),
      approaches: parsed.approaches,
      optimalFiles,
      fileVerdicts,
      debuggingProfile: parsed.debuggingProfile,
      followUpQuestions: (parsed.followUpQuestions ?? []).slice(0, 3),
      signals,
    };

    return NextResponse.json(report, { status: 200 });
  } catch (error) {
    if (isAbortError(error) || request.signal.aborted) {
      return NextResponse.json({ error: "Evaluation canceled." }, { status: 499 });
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
      { error: `Evaluation failed: ${message}` },
      { status: 502 }
    );
  }
}
