import { getOptimalReferences } from "@/data/optimalReferences";
import { analyzeSubmissionSignals, computeLineDiffStats } from "@/lib/diffUtils";
import type {
  BugConfig,
  CandidateTelemetry,
  DebuggingProfile,
  EvaluationReport,
  FileVerdict,
  FollowUpQuestion,
  HiringSignal,
  InjectedAssessment,
  RepoFile,
  Repository,
  SubmissionSignals,
} from "@/types/assessment";

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function mapHiringSignal(score: number): HiringSignal {
  if (score >= 85) return "strong_match";
  if (score >= 68) return "solid_fix";
  if (score >= 40) return "partial_fix";
  return "needs_review";
}

function countAddedPattern(
  before: string,
  after: string,
  pattern: RegExp
): number {
  const beforeMatches = (before.match(pattern) ?? []).length;
  const afterMatches = (after.match(pattern) ?? []).length;
  return Math.max(0, afterMatches - beforeMatches);
}

function deriveDebuggingProfile(
  telemetry: CandidateTelemetry,
  signals: SubmissionSignals
): DebuggingProfile {
  const visibleRuns = telemetry.testRuns.filter((r) => r.kind === "visible").length;
  const preEditReads = telemetry.filesInspectedBeforeFirstEdit.length;
  const ttfe = telemetry.timeToFirstEditSeconds;
  const hintsUsed = telemetry.hintsRevealed.length;

  if (signals.hasZeroEdits) {
    return {
      persona: "Unattempted Submission",
      insight:
        "No source edits were recorded before submission; the workspace remains identical to the injected baseline.",
    };
  }

  if ((visibleRuns >= 3 && hintsUsed >= 2) || (visibleRuns >= 4 && signals.hiddenPassRate < 0.7)) {
    return {
      persona: "Trial-and-Error Explorer",
      insight: `Iterated across ${visibleRuns} test runs with ${hintsUsed} hint${hintsUsed === 1 ? "" : "s"} revealed while converging on the underlying cross-file fault.`,
    };
  }

  if (preEditReads >= 2 && (ttfe === null || ttfe >= 20)) {
    return {
      persona: "Methodical Investigator",
      insight: `Inspected ${preEditReads} files over ${ttfe ?? telemetry.elapsedSeconds}s before writing the first edit, reducing guesswork and blast radius.`,
    };
  }

  if (visibleRuns >= 2 && signals.hiddenPassRate >= 0.75) {
    return {
      persona: "Test-Driven Debugger",
      insight: `Validated hypotheses across ${visibleRuns} runner executions while achieving ${Math.round(signals.hiddenPassRate * 100)}% hidden verification pass rate.`,
    };
  }

  return {
    persona: "Rapid Surgical Patcher",
    insight: `Moved directly to targeted edits within ${ttfe ?? 0}s across ${signals.candidateModifiedPaths.length} modified file${signals.candidateModifiedPaths.length === 1 ? "" : "s"}.`,
  };
}

function buildFileVerdicts(
  injectedAssessment: InjectedAssessment,
  candidateFiles: RepoFile[],
  signals: SubmissionSignals
): FileVerdict[] {
  const originalByPath = new Map(injectedAssessment.originalFiles.map((f) => [f.path, f.content]));
  const candidateByPath = new Map(candidateFiles.map((f) => [f.path, f.content]));
  const mutatedSet = new Set(injectedAssessment.mutatedPaths);

  const allPaths = Array.from(
    new Set([...injectedAssessment.mutatedPaths, ...signals.candidateModifiedPaths])
  );

  return allPaths.map((path) => {
    const stats = signals.fileDiffs[path] ?? {
      addedLines: 0,
      removedLines: 0,
      changedLines: 0,
    };

    if (!mutatedSet.has(path)) {
      return {
        path,
        status: "extra_edit",
        ...stats,
        summary: "Modified outside the injected fault scope (expanded blast radius).",
      };
    }

    if (!signals.candidateModifiedPaths.includes(path)) {
      return {
        path,
        status: "unaddressed",
        ...stats,
        summary: "Target fault file left unmodified from the injected baseline.",
      };
    }

    const diffFromClean = computeLineDiffStats(
      originalByPath.get(path) ?? "",
      candidateByPath.get(path) ?? ""
    );
    const fullyFixed =
      (signals.hiddenPassRate === 1 && signals.visiblePassRate === 1) ||
      diffFromClean.changedLines === 0;

    return {
      path,
      status: fullyFixed ? "fixed" : "partial",
      ...stats,
      summary: fullyFixed
        ? "Resolved fault cleanly with minimal scoped edits."
        : "File edited, though remaining hidden assertions still fail or differ from baseline invariants.",
    };
  });
}

function buildFollowUpQuestions(
  injectedAssessment: InjectedAssessment,
  signals: SubmissionSignals,
  telemetry: CandidateTelemetry
): FollowUpQuestion[] {
  const primaryFile =
    signals.touchedTargetPaths[0] ?? injectedAssessment.mutatedPaths[0];
  const secondaryFile =
    signals.untouchedTargetPaths[0] ?? injectedAssessment.mutatedPaths[1];
  const extraFile = signals.unrelatedModifiedPaths[0];

  const questions: FollowUpQuestion[] = [];

  if (signals.hasZeroEdits) {
    questions.push(
      {
        id: "fq-1",
        anchorFile: primaryFile,
        question: `Walk through how you would start triaging ${injectedAssessment.ticket.id} if you had another 15 minutes — which module would you inspect first?`,
        rationale: "Assesses systematic debugging entry points and ability to isolate symptoms from tickets.",
      },
      {
        id: "fq-2",
        anchorFile: secondaryFile ?? primaryFile,
        question: "How would you reproduce the reported failure in a minimal unit test before touching production logic?",
        rationale: "Evaluates test-first isolation discipline under real incident constraints.",
      },
      {
        id: "fq-3",
        question: "Which observability signal or invariant check would have caught this defect earlier in CI/CD?",
        rationale: "Tests preventive engineering mindset beyond reactive patching.",
      }
    );
    return questions;
  }

  if (signals.hiddenPassRate === 1) {
    questions.push({
      id: "fq-1",
      anchorFile: primaryFile,
      question: `Your fix in ${primaryFile} passed hidden verification. What edge case or malformed input could still break this code path in production?`,
      rationale: "Listen for defensive validation, boundary awareness, and explicit invariants beyond passing tests.",
    });
  } else {
    questions.push({
      id: "fq-1",
      anchorFile: secondaryFile ?? primaryFile,
      question: `Why did ${signals.untouchedTargetPaths.length > 0 ? `${secondaryFile} stay unchanged` : `${primaryFile} still trigger hidden test failures`} despite addressing the initial symptom?`,
      rationale: "Evaluates whether the candidate grasps cross-module fault propagation vs. single-file patching.",
    });
  }

  if (extraFile) {
    questions.push({
      id: "fq-2",
      anchorFile: extraFile,
      question: `You also modified ${extraFile} outside the injected fault boundary — what risk were you addressing there, and how did you verify no regressions were introduced?`,
      rationale: "Probes blast-radius awareness and deliberate scope control during incident hotfixes.",
    });
  } else {
    questions.push({
      id: "fq-2",
      anchorFile: injectedAssessment.mutatedPaths[1] ?? primaryFile,
      question: "How would you refactor these interdependent modules so the invariant you fixed is impossible to violate in future changes?",
      rationale: "Differentiates tactical patching from durable architectural thinking (types, pure helpers, guards).",
    });
  }

  const hintsCount = telemetry.hintsRevealed.length;
  questions.push({
    id: "fq-3",
    anchorFile: primaryFile,
    question:
      hintsCount > 0
        ? `After using ${hintsCount} hint${hintsCount === 1 ? "" : "s"}, what specific clue shifted your hypothesis, and what diagnostic step would help you uncover it independently next time?`
        : `You solved the investigation with ${telemetry.testRuns.filter((r) => r.kind === "visible").length} visible test run(s) and zero hints. Which assumption did you verify first to narrow the search space?`,
    rationale: "Reveals metacognitive debugging strategy and how the engineer forms/falsifies hypotheses.",
  });

  return questions;
}

function buildApproachCopy(
  repository: Repository,
  injectedAssessment: InjectedAssessment,
  signals: SubmissionSignals,
  hiddenPassed: number,
  hiddenTotal: number
) {
  const isPulsePay = repository.id === "pulsepay-checkout";
  const isSyncBoard = repository.id === "syncboard-pipeline";

  const candidateHeadline = signals.hasZeroEdits
    ? "No Patch Submitted"
    : signals.hiddenPassRate === 1
      ? signals.unrelatedModifiedPaths.length === 0
        ? "Targeted Cross-File Fix"
        : "Functional Fix (Wide Scope)"
      : signals.touchedTargetPaths.length > 0
        ? "Partial Remediation Attempt"
        : "Off-Target Modification";

  const candidateStrengths: string[] = [];
  const candidateGaps: string[] = [];

  if (signals.hasZeroEdits) {
    candidateGaps.push("No source files were edited relative to the injected baseline.");
    candidateGaps.push("Hidden verification assertions remained unaddressed.");
  } else {
    if (signals.touchedTargetPaths.length > 0) {
      candidateStrengths.push(
        `Correctly identified ${signals.touchedTargetPaths.length}/${injectedAssessment.mutatedPaths.length} target fault file(s).`
      );
    }
    if (signals.unrelatedModifiedPaths.length === 0) {
      candidateStrengths.push("Zero unintended modifications outside the fault boundary.");
    } else {
      candidateGaps.push(
        `Modified ${signals.unrelatedModifiedPaths.length} unrelated file(s): ${signals.unrelatedModifiedPaths.join(", ")}.`
      );
    }
    if (signals.hiddenPassRate === 1) {
      candidateStrengths.push(`Cleared ${hiddenPassed}/${hiddenTotal} hidden verification assertions.`);
    } else {
      candidateGaps.push(
        `Passed ${hiddenPassed}/${hiddenTotal} hidden verification checks — edge-case defects remain.`
      );
    }
    if (signals.untouchedTargetPaths.length > 0) {
      candidateGaps.push(`Did not modify ${signals.untouchedTargetPaths.join(", ")}.`);
    }
  }

  if (candidateStrengths.length === 0) {
    candidateStrengths.push("Baseline repository structure remained syntactically intact.");
  }
  if (candidateGaps.length === 0) {
    candidateGaps.push("Consider extracting helper guards for stronger long-term readability.");
  }

  const actual = isPulsePay
    ? {
        headline: "Procedural Pricing Pipeline",
        approachSummary:
          "Original PulsePay services inline promo filtering, running balance updates, and taxable-base aggregation inside two cohesive service functions backed by integer-cent utilities.",
        strengths: [
          "Uses integer cents and largest-remainder allocation to avoid floating-point penny drift.",
          "Separates currency rounding helpers from discount and cart orchestration.",
        ],
        fragilities: [
          "Loop logic mixes expiration, exclusivity, and base clamping inside a single large function.",
          "Line-level allocation and subtotal arrays sit side-by-side, making accidental raw subtotal reuse easy.",
        ],
      }
    : isSyncBoard
      ? {
          headline: "Inline DFS & Guard Orchestration",
          approachSummary:
            "Original SyncBoard couples three-color DFS cycle detection with inline Kahn sorting in dependencyResolver.ts and delegates RBAC checks directly from boardController.ts.",
          strengths: [
            "Clean separation of TaskStore snapshots from graph algorithms and permission matrix.",
            "Optimistic concurrency updates roll back atomically on remote sync failures.",
          ],
          fragilities: [
            "Magic numeric DFS colors (0/1/2) reduce readability for quick incident triage.",
            "Optional trailing parameter on assertCanPerform allows callers to silently skip transition checks.",
          ],
        }
      : {
          headline: "Baseline Repository Implementation",
          approachSummary:
            "The original implementation satisfies existing requirements within the imported repository structure.",
          strengths: ["Preserves established module boundaries and public interfaces."],
          fragilities: ["Relies on runtime invariants without extra defensive helper encapsulation."],
        };

  const optimal = isPulsePay
    ? {
        headline: "Pure Helpers & Invariant Guards",
        architectureSummary:
          "Decomposes discount evaluation into immutable, single-purpose helpers (subtotal, eligible base, promo queue normalization) and enforces explicit integer-cent assertions before tax aggregation.",
        improvements: [
          "Zero input mutation and explicit non-negative remaining-balance clamping.",
          "Dedicated computeTaxableBaseCents helper removes ambiguity between raw and allocated line totals.",
        ],
        whyItScales:
          "New promo types or regional tax jurisdictions can be tested and added without risking regressions in stacking or rounding paths.",
      }
    : isSyncBoard
      ? {
          headline: "Typed States & Centralized Gating",
          architectureSummary:
            "Replaces raw numeric DFS markers with named VisitState constants, deduplicates edges during Kahn in-degree calculation, and centralizes blocker gating via a typed GATED_EXECUTION_STATUSES set.",
          improvements: [
            "Validates topological output length as an extra runtime defense against graph corruption.",
            "Clones returned audit events and rejects blank task titles at controller boundaries.",
          ],
          whyItScales:
            "Prevents subtle state-transition bypasses as new task statuses, roles, or concurrent sync adapters are introduced.",
      }
      : {
          headline: "Baseline Reference (Live AI Unlocks Refactors)",
          architectureSummary:
            "Uses the verified clean baseline for comparison in offline Demo Mode. Switch to Live AI Evaluator to synthesize repository-specific best-practice refactoring.",
          improvements: ["Restores all original repository invariants with minimal diff surface."],
          whyItScales: "Keeps external repository comparisons deterministic without network dependency.",
        };

  return {
    candidate: {
      headline: candidateHeadline,
      strategySummary: signals.hasZeroEdits
        ? "Submitted without modifying any workspace files relative to the buggy starting snapshot."
        : `Modified ${signals.candidateModifiedPaths.length} file(s) (+${signals.totalAddedLines} / -${signals.totalRemovedLines} lines), addressing ${signals.touchedTargetPaths.length} of ${injectedAssessment.mutatedPaths.length} target fault file(s).`,
      strengths: candidateStrengths,
      gaps: candidateGaps,
    },
    actual,
    optimal,
  };
}

export function generateDemoEvaluationReport(params: {
  repository: Repository;
  bugConfig: BugConfig;
  injectedAssessment: InjectedAssessment;
  candidateFiles: RepoFile[];
  telemetry: CandidateTelemetry;
}): EvaluationReport {
  const { repository, injectedAssessment, candidateFiles, telemetry } = params;
  const signals = analyzeSubmissionSignals(injectedAssessment, candidateFiles, telemetry);

  const visiblePassed = telemetry.finalVisibleTestResult?.passed ?? 0;
  const visibleTotal = telemetry.finalVisibleTestResult?.total ?? 0;
  const hiddenPassed = telemetry.finalHiddenTestResult?.passed ?? 0;
  const hiddenTotal = telemetry.finalHiddenTestResult?.total ?? 0;

  const buggyByPath = new Map(injectedAssessment.buggyFiles.map((f) => [f.path, f.content]));
  const candidateByPath = new Map(candidateFiles.map((f) => [f.path, f.content]));

  const targetCoverage =
    injectedAssessment.mutatedPaths.length > 0
      ? signals.touchedTargetPaths.length / injectedAssessment.mutatedPaths.length
      : 0;

  // 1. Root Cause Accuracy (0-100)
  let rootCauseScore: number;
  if (signals.hasZeroEdits) {
    rootCauseScore = 8;
  } else {
    rootCauseScore =
      signals.hiddenPassRate * 70 + signals.visiblePassRate * 20 + targetCoverage * 10;
    if (hiddenTotal > 0 && hiddenPassed === 0) {
      rootCauseScore = Math.min(rootCauseScore, 19);
    }
  }
  rootCauseScore = clampScore(rootCauseScore);

  // 2. Blast Radius Control (0-100)
  const totalChurn = signals.totalAddedLines + signals.totalRemovedLines;
  let blastRadiusScore: number;
  if (signals.hasZeroEdits) {
    blastRadiusScore = 30;
  } else {
    blastRadiusScore = 100 - signals.unrelatedModifiedPaths.length * 20;
    if (totalChurn > 80) {
      blastRadiusScore -= Math.min(25, Math.round((totalChurn - 80) * 0.4));
    }
  }
  blastRadiusScore = clampScore(blastRadiusScore);

  // 3. Edge-Case & Test Resilience (0-100)
  const visibleRuns = telemetry.testRuns.filter((r) => r.kind === "visible");
  const lastEditEvent = [...telemetry.timelineEvents]
    .reverse()
    .find((evt) => evt.type === "file_edited");
  const lastVisibleRun = visibleRuns[visibleRuns.length - 1];
  const ranTestsAfterLastEdit =
    !lastEditEvent || (lastVisibleRun !== undefined && lastVisibleRun.timestamp >= lastEditEvent.timestamp);

  let edgeCasesScore: number;
  if (signals.hasZeroEdits) {
    edgeCasesScore = Math.min(20, Math.round(signals.visiblePassRate * 20));
  } else {
    edgeCasesScore =
      signals.hiddenPassRate * 65 +
      signals.visiblePassRate * 25 +
      (ranTestsAfterLastEdit && visibleRuns.length > 0 ? 10 : 0);
  }
  edgeCasesScore = clampScore(edgeCasesScore);

  // 4. Code Maintainability (0-100)
  let addedConsoleLogs = 0;
  let addedHackyReturns = 0;
  for (const path of signals.candidateModifiedPaths) {
    const before = buggyByPath.get(path) ?? "";
    const after = candidateByPath.get(path) ?? "";
    addedConsoleLogs += countAddedPattern(before, after, /\bconsole\.(log|warn|debug)\s*\(/g);
    addedHackyReturns += countAddedPattern(before, after, /\breturn\s+(true|false|0|null)\s*;/g);
  }

  let maintainabilityScore: number;
  if (signals.hasZeroEdits) {
    maintainabilityScore = 35;
  } else {
    maintainabilityScore = 82;
    if (signals.hiddenPassRate === 1 && signals.unrelatedModifiedPaths.length === 0) {
      maintainabilityScore += 14;
    }
    maintainabilityScore -= Math.min(24, addedConsoleLogs * 8);
    if (totalChurn > 100) maintainabilityScore -= 12;
    if (addedHackyReturns >= 2 && signals.hiddenPassRate < 1) {
      maintainabilityScore -= 10;
    }
  }
  maintainabilityScore = clampScore(maintainabilityScore);

  // Hint calibration penalty (4 pts per revealed hint, capped at -12)
  const hintPenaltyApplied = Math.min(12, telemetry.hintsRevealed.length * 4);

  const weightedRaw =
    rootCauseScore * 0.4 +
    edgeCasesScore * 0.25 +
    blastRadiusScore * 0.2 +
    maintainabilityScore * 0.15;

  let overallScore = clampScore(weightedRaw - hintPenaltyApplied);
  if (signals.hasZeroEdits || (hiddenTotal > 0 && hiddenPassed === 0)) {
    overallScore = Math.min(overallScore, 34);
  }

  const hiringSignal = mapHiringSignal(overallScore);
  const debuggingProfile = deriveDebuggingProfile(telemetry, signals);
  const optimalFiles = getOptimalReferences(
    repository.id,
    injectedAssessment.mutatedPaths,
    injectedAssessment.originalFiles
  );
  const fileVerdicts = buildFileVerdicts(injectedAssessment, candidateFiles, signals);
  const approaches = buildApproachCopy(
    repository,
    injectedAssessment,
    signals,
    hiddenPassed,
    hiddenTotal
  );
  const followUpQuestions = buildFollowUpQuestions(injectedAssessment, signals, telemetry);

  const executiveSummary = signals.hasZeroEdits
    ? `Candidate submitted ${injectedAssessment.ticket.id} with zero source modifications, leaving ${hiddenPassed}/${hiddenTotal} hidden verification checks passing. Score is capped under 35 (Needs Review) to reflect an unattempted remediation.`
    : signals.hiddenPassRate === 1
      ? `Candidate resolved ${injectedAssessment.ticket.id} with ${visiblePassed}/${visibleTotal} visible and ${hiddenPassed}/${hiddenTotal} hidden tests passing across ${signals.candidateModifiedPaths.length} modified file(s)${hintPenaltyApplied > 0 ? ` (-${hintPenaltyApplied}pt hint calibration)` : ""}. ${signals.unrelatedModifiedPaths.length === 0 ? "Blast radius stayed strictly confined to the target fault modules." : `Note: ${signals.unrelatedModifiedPaths.length} unrelated file(s) were also modified.`}`
      : `Candidate modified ${signals.candidateModifiedPaths.length} file(s) on ${injectedAssessment.ticket.id}, passing ${visiblePassed}/${visibleTotal} visible and ${hiddenPassed}/${hiddenTotal} hidden verification checks. ${signals.untouchedTargetPaths.length > 0 ? `${signals.untouchedTargetPaths.join(", ")} remained untouched, leaving cross-file root causes partially unaddressed.` : "Core edge-case invariants in the hidden verification suite still fail."}`;

  return {
    id: `eval-demo-${Date.now()}`,
    assessmentId: injectedAssessment.id,
    repositoryId: repository.id,
    ticketId: injectedAssessment.ticket.id,
    evaluatedAt: new Date().toISOString(),
    sourceMode: "demo",
    overallScore,
    hiringSignal,
    executiveSummary,
    hintPenaltyApplied,
    visibleTestsPassed: visiblePassed,
    visibleTestsTotal: visibleTotal,
    hiddenTestsPassed: hiddenPassed,
    hiddenTestsTotal: hiddenTotal,
    rubric: [
      {
        key: "root_cause",
        label: "Root Cause Accuracy",
        score: rootCauseScore,
        summary:
          rootCauseScore >= 80
            ? "Pinpointed and corrected the underlying cross-file semantic defect."
            : rootCauseScore >= 40
              ? "Addressed part of the fault path but left invariant gaps unresolved."
              : "Underlying root cause remains unresolved against hidden verification tests.",
        evidence: [
          `Hidden verification: ${hiddenPassed}/${hiddenTotal} passed (${Math.round(signals.hiddenPassRate * 100)}%).`,
          `Target file coverage: ${signals.touchedTargetPaths.length}/${injectedAssessment.mutatedPaths.length} mutated file(s) edited.`,
        ],
      },
      {
        key: "blast_radius",
        label: "Blast Radius Control",
        score: blastRadiusScore,
        summary:
          signals.hasZeroEdits
            ? "No patch submitted to evaluate edit scoping."
            : signals.unrelatedModifiedPaths.length === 0
              ? "Surgical diff confined strictly to the implicated fault files."
              : "Changes spilled outside the target modules, raising regression risk.",
        evidence: [
          `Unrelated files modified: ${signals.unrelatedModifiedPaths.length}${signals.unrelatedModifiedPaths.length > 0 ? ` (${signals.unrelatedModifiedPaths.join(", ")})` : ""}.`,
          `Total line churn: +${signals.totalAddedLines} / -${signals.totalRemovedLines} lines.`,
        ],
      },
      {
        key: "edge_cases",
        label: "Edge-Case & Test Resilience",
        score: edgeCasesScore,
        summary:
          edgeCasesScore >= 80
            ? "Fix holds under both visible unit tests and hidden edge-case assertions."
            : "Boundary conditions or unverified edits remain exposed.",
        evidence: [
          `Visible suite: ${visiblePassed}/${visibleTotal} passed; ${telemetry.testRuns.filter((r) => r.kind === "visible").length} interactive run(s).`,
          telemetry.hintsRevealed.length > 0
            ? `Hints used: ${telemetry.hintsRevealed.length} (-${hintPenaltyApplied} pts calibrated from overall score).`
            : "Completed with 0 progressive hints revealed.",
        ],
      },
      {
        key: "maintainability",
        label: "Code Maintainability",
        score: maintainabilityScore,
        summary:
          addedConsoleLogs > 0
            ? "Cleanliness reduced by leftover debug logging statements."
            : maintainabilityScore >= 85
              ? "Idiomatic, concise fix aligned with repository architecture."
              : "Functional readability is acceptable; helper extraction would improve clarity.",
        evidence: [
          `Leftover console debug statements added: ${addedConsoleLogs}.`,
          ranTestsAfterLastEdit
            ? "Verification tests ran after the final edit."
            : "Source edits occurred after the last interactive visible test run.",
        ],
      },
    ],
    approaches,
    optimalFiles,
    fileVerdicts,
    debuggingProfile,
    followUpQuestions,
    signals,
  };
}
