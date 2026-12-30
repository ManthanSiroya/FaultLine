import type {
  CandidateTelemetry,
  InjectedAssessment,
  LineDiffStats,
  RepoFile,
  SubmissionSignals,
  TestRunResult,
} from "@/types/assessment";

function normalizeContent(content: string): string {
  return content.replace(/\r\n/g, "\n").trim();
}

function splitLines(content: string): string[] {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized) return [];
  const lines = normalized.split("\n");
  // Trim trailing empty newline element so newline style doesn't skew counts
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

export function getChangedFilePaths(
  baseFiles: RepoFile[],
  targetFiles: RepoFile[]
): string[] {
  const loadedBase = baseFiles.filter((f) => f.loaded !== false);
  const loadedTarget = targetFiles.filter((f) => f.loaded !== false);
  const baseByPath = new Map(loadedBase.map((f) => [f.path, normalizeContent(f.content)]));
  const targetByPath = new Map(loadedTarget.map((f) => [f.path, normalizeContent(f.content)]));
  const allPaths = Array.from(new Set([...baseByPath.keys(), ...targetByPath.keys()]));

  return allPaths
    .filter((filePath) => {
      // Skip paths missing from either side when caused by lazy stub omission
      if (!baseByPath.has(filePath) || !targetByPath.has(filePath)) return false;
      return baseByPath.get(filePath) !== targetByPath.get(filePath);
    })
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Computes line-level diff statistics using LCS on normal files and
 * multiset line counting as a fast safeguard for very large files.
 */
export function computeLineDiffStats(before: string, after: string): LineDiffStats {
  const a = splitLines(before);
  const b = splitLines(after);

  if (a.length === 0 && b.length === 0) {
    return { addedLines: 0, removedLines: 0, changedLines: 0 };
  }

  // Trim shared prefix and suffix to shrink DP table dramatically
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }

  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }

  const sliceA = a.slice(start, endA + 1);
  const sliceB = b.slice(start, endB + 1);

  if (sliceA.length === 0 && sliceB.length === 0) {
    return { addedLines: 0, removedLines: 0, changedLines: 0 };
  }

  let commonCount = 0;

  if (sliceA.length * sliceB.length <= 160_000) {
    const m = sliceA.length;
    const n = sliceB.length;
    let prev = new Uint16Array(n + 1);
    let curr = new Uint16Array(n + 1);

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (sliceA[i - 1] === sliceB[j - 1]) {
          curr[j] = prev[j - 1] + 1;
        } else {
          curr[j] = prev[j] >= curr[j - 1] ? prev[j] : curr[j - 1];
        }
      }
      const swap = prev;
      prev = curr;
      curr = swap;
      curr.fill(0);
    }

    commonCount = prev[n];
  } else {
    const freq = new Map<string, number>();
    for (const line of sliceA) {
      freq.set(line, (freq.get(line) ?? 0) + 1);
    }
    for (const line of sliceB) {
      const count = freq.get(line) ?? 0;
      if (count > 0) {
        commonCount += 1;
        freq.set(line, count - 1);
      }
    }
  }

  const removedLines = sliceA.length - commonCount;
  const addedLines = sliceB.length - commonCount;
  const changedLines = Math.max(removedLines, addedLines);

  return { addedLines, removedLines, changedLines };
}

function computePassRate(result: TestRunResult | null): number {
  if (!result || result.compileError || result.total <= 0) return 0;
  return result.passed / result.total;
}

export function analyzeSubmissionSignals(
  injectedAssessment: InjectedAssessment,
  candidateFiles: RepoFile[],
  telemetry: CandidateTelemetry
): SubmissionSignals {
  const loadedBuggy = injectedAssessment.buggyFiles.filter((f) => f.loaded !== false);
  const loadedCandidate = candidateFiles.filter((f) => f.loaded !== false);
  const buggyByPath = new Map(loadedBuggy.map((f) => [f.path, f.content]));
  const candidateByPath = new Map(loadedCandidate.map((f) => [f.path, f.content]));

  const candidateModifiedPaths = getChangedFilePaths(loadedBuggy, loadedCandidate);

  const mutatedSet = new Set(injectedAssessment.mutatedPaths);
  const touchedTargetPaths = candidateModifiedPaths.filter((p) => mutatedSet.has(p));
  const untouchedTargetPaths = injectedAssessment.mutatedPaths.filter(
    (p) => !candidateModifiedPaths.includes(p)
  );
  const unrelatedModifiedPaths = candidateModifiedPaths.filter((p) => !mutatedSet.has(p));

  const inspectedPaths = Array.from(
    new Set([...injectedAssessment.mutatedPaths, ...candidateModifiedPaths])
  );

  const fileDiffs: Record<string, LineDiffStats> = {};
  let totalAddedLines = 0;
  let totalRemovedLines = 0;

  for (const path of inspectedPaths) {
    const stats = computeLineDiffStats(
      buggyByPath.get(path) ?? "",
      candidateByPath.get(path) ?? ""
    );
    fileDiffs[path] = stats;
    totalAddedLines += stats.addedLines;
    totalRemovedLines += stats.removedLines;
  }

  return {
    candidateModifiedPaths,
    touchedTargetPaths,
    untouchedTargetPaths,
    unrelatedModifiedPaths,
    hasZeroEdits: candidateModifiedPaths.length === 0,
    visiblePassRate: computePassRate(telemetry.finalVisibleTestResult),
    hiddenPassRate: computePassRate(telemetry.finalHiddenTestResult),
    totalAddedLines,
    totalRemovedLines,
    fileDiffs,
  };
}
