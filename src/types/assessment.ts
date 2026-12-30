export type AssessmentStage = "setup" | "candidate" | "report";

export type BugCategory =
  | "state_data_flow"
  | "async_race"
  | "business_logic"
  | "security_validation"
  | "performance_memory";

export type DifficultyTier = "junior" | "mid" | "senior" | "staff";

export type TimerConfig = 15 | 30 | 45 | null;

export type ExecutionMode = "vitest_worker" | "ai_verifier";

export interface RepoFile {
  path: string;
  content: string;
  language: string;
  lineCount: number;
  sizeBytes?: number;
  loaded?: boolean;
}

export interface Repository {
  id: string;
  name: string;
  source: "sample" | "github";
  repoUrl?: string;
  owner?: string;
  repoName?: string;
  branch?: string;
  totalRepoFiles?: number;
  truncatedTree?: boolean;
  primaryLanguage?: string;
  description: string;
  domainTag: string;
  techTags?: string[];
  defaultBranch?: string;
  files: RepoFile[];
  defaultTargetPaths: string[];
}

export interface BugConfig {
  category: BugCategory;
  difficulty: DifficultyTier;
  bugCount: 1 | 2 | 3;
  crossFilePropagation: boolean;
  targetFilePaths: string[];
  customInstructions: string;
  timeLimitMinutes: TimerConfig;
}

export interface IncidentTicket {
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
  progressiveHints: [string, string, string];
}

export interface HiddenTestFile {
  path: string;
  content: string;
}

export interface BugManifestItem {
  id: string;
  title: string;
  category: BugCategory;
  affectedFiles: string[];
  rootCause: string;
  intendedOriginalBehavior: string;
  optimalSolutionNotes: string;
}

export interface InjectedAssessment {
  id: string;
  createdAt: string;
  repositoryId: string;
  sourceMode: "live_ai" | "demo";
  executionMode?: ExecutionMode;
  primaryLanguage?: string;
  modelUsed?: string;
  originalFiles: RepoFile[];
  buggyFiles: RepoFile[];
  mutatedPaths: string[];
  ticket: IncidentTicket;
  hiddenTest: HiddenTestFile;
  bugManifest: BugManifestItem[];
}

export interface TestCaseResult {
  name: string;
  status: "passed" | "failed";
  durationMs: number;
  error?: string;
  stack?: string;
}

export interface TestSuiteResult {
  name: string;
  filePath: string;
  tests: TestCaseResult[];
  passed: number;
  failed: number;
  durationMs: number;
}

export interface RunnerLogEntry {
  level: "log" | "warn" | "error";
  message: string;
  timestamp: number;
}

export interface TestRunResult {
  runId: string;
  passed: number;
  failed: number;
  total: number;
  durationMs: number;
  suites: TestSuiteResult[];
  logs: RunnerLogEntry[];
  compileError?: string;
  engine?: ExecutionMode;
  verifierNote?: string;
}

export type TelemetryEventType =
  | "session_started"
  | "file_opened"
  | "file_edited"
  | "file_reset"
  | "all_files_reset"
  | "tests_run"
  | "hint_revealed"
  | "timer_paused"
  | "timer_resumed"
  | "timer_expired"
  | "session_submitted";

export interface TelemetryEvent {
  id: string;
  type: TelemetryEventType;
  timestamp: number;
  elapsedSeconds: number;
  path?: string;
  detail?: string;
}

export interface TelemetryTestRun {
  runId: string;
  timestamp: number;
  elapsedSeconds: number;
  passed: number;
  failed: number;
  total: number;
  durationMs: number;
  kind: "visible" | "hidden";
}

export interface CandidateTelemetry {
  startedAt: number;
  submittedAt: number | null;
  elapsedSeconds: number;
  timeLimitSeconds: number | null;
  timeToFirstEditSeconds: number | null;
  filesInspectedBeforeFirstEdit: string[];
  fileVisitCounts: Record<string, number>;
  hintsRevealed: number[];
  testRuns: TelemetryTestRun[];
  timelineEvents: TelemetryEvent[];
  finalVisibleTestResult: TestRunResult | null;
  finalHiddenTestResult: TestRunResult | null;
}

// Phase 3 — 3-Way Evaluation Report types
export type HiringSignal =
  | "strong_match"
  | "solid_fix"
  | "partial_fix"
  | "needs_review";

export interface RubricMetric {
  key: "root_cause" | "blast_radius" | "edge_cases" | "maintainability";
  label: string;
  score: number;
  summary: string;
  evidence: string[];
}

export interface ApproachComparison {
  candidate: {
    headline: string;
    strategySummary: string;
    strengths: string[];
    gaps: string[];
  };
  actual: {
    headline: string;
    approachSummary: string;
    strengths: string[];
    fragilities: string[];
  };
  optimal: {
    headline: string;
    architectureSummary: string;
    improvements: string[];
    whyItScales: string;
  };
}

export interface OptimalFileRef {
  path: string;
  content: string;
  rationale: string;
}

export type FileVerdictStatus =
  | "fixed"
  | "partial"
  | "unaddressed"
  | "extra_edit";

export interface FileVerdict {
  path: string;
  status: FileVerdictStatus;
  addedLines: number;
  removedLines: number;
  changedLines: number;
  summary: string;
}

export interface DebuggingProfile {
  persona:
    | "Methodical Investigator"
    | "Test-Driven Debugger"
    | "Rapid Surgical Patcher"
    | "Trial-and-Error Explorer"
    | "Unattempted Submission";
  insight: string;
}

export interface FollowUpQuestion {
  id: string;
  anchorFile?: string;
  question: string;
  rationale: string;
}

export interface LineDiffStats {
  addedLines: number;
  removedLines: number;
  changedLines: number;
}

export interface SubmissionSignals {
  candidateModifiedPaths: string[];
  touchedTargetPaths: string[];
  untouchedTargetPaths: string[];
  unrelatedModifiedPaths: string[];
  hasZeroEdits: boolean;
  visiblePassRate: number;
  hiddenPassRate: number;
  totalAddedLines: number;
  totalRemovedLines: number;
  fileDiffs: Record<string, LineDiffStats>;
}

export interface EvaluationReport {
  id: string;
  assessmentId: string;
  repositoryId: string;
  ticketId: string;
  evaluatedAt: string;
  sourceMode: "live_ai" | "demo";
  modelUsed?: string;
  overallScore: number;
  hiringSignal: HiringSignal;
  executiveSummary: string;
  hintPenaltyApplied: number;
  visibleTestsPassed: number;
  visibleTestsTotal: number;
  hiddenTestsPassed: number;
  hiddenTestsTotal: number;
  rubric: RubricMetric[];
  approaches: ApproachComparison;
  optimalFiles: OptimalFileRef[];
  fileVerdicts: FileVerdict[];
  debuggingProfile: DebuggingProfile;
  followUpQuestions: FollowUpQuestion[];
  signals: SubmissionSignals;
}
