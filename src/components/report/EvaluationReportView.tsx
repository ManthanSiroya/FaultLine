"use client";

import * as React from "react";
import {
  AlertCircle,
  ArrowLeft,
  FileDiff,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
} from "lucide-react";
import { DebuggingTimeline } from "@/components/report/DebuggingTimeline";
import { FollowUpQuestionsCard } from "@/components/report/FollowUpQuestionsCard";
import { ReportHeaderHero } from "@/components/report/ReportHeaderHero";
import { RubricRadarSection } from "@/components/report/RubricRadarSection";
import { ThreeWayApproachGrid } from "@/components/report/ThreeWayApproachGrid";
import { ThreeWayDiffExplorer } from "@/components/report/ThreeWayDiffExplorer";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";

const EVAL_PHASES = [
  "Analyzing candidate patch & blast radius...",
  "Synthesizing optimal reference solution...",
  "Computing engineering rubric & debugging telemetry...",
];

export function EvaluationReportView() {
  const repository = useAssessmentStore((s) => s.repository);
  const injectedAssessment = useAssessmentStore((s) => s.injectedAssessment);
  const candidateFiles = useAssessmentStore((s) => s.candidateFiles);
  const telemetry = useAssessmentStore((s) => s.candidateTelemetry);
  const evaluationReport = useAssessmentStore((s) => s.evaluationReport);
  const isEvaluating = useAssessmentStore((s) => s.isEvaluating);
  const evaluationPhaseText = useAssessmentStore((s) => s.evaluationPhaseText);
  const evaluationError = useAssessmentStore((s) => s.evaluationError);
  const isPreparingInjection = useAssessmentStore((s) => s.isPreparingInjection);
  const isSubmitting = useAssessmentStore((s) => s.isSubmitting);
  const demoMode = useAssessmentStore((s) => s.demoMode);

  const launchBugInjection = useAssessmentStore((s) => s.launchBugInjection);
  const generateEvaluationReport = useAssessmentStore((s) => s.generateEvaluationReport);
  const submitCandidateFix = useAssessmentStore((s) => s.submitCandidateFix);
  const resetToNewAssessment = useAssessmentStore((s) => s.resetToNewAssessment);
  const setStage = useAssessmentStore((s) => s.setStage);
  const cancelActiveAiRequest = useAssessmentStore((s) => s.cancelActiveAiRequest);

  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const isActiveOverlay = isEvaluating || isSubmitting;

  React.useEffect(() => {
    if (!isActiveOverlay) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isActiveOverlay]);

  // Empty state: navigated directly to Step 3 with no active assessment
  if (!injectedAssessment) {
    return (
      <div className="subtle-grid-bg flex h-[calc(100vh-3.5rem)] items-center justify-center p-6">
        <div className="surface-frosted w-full max-w-md rounded-xl border border-[#E2E8F0] p-6 text-center dark:border-white/[0.08] dark:bg-[#111114]">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-[#0284C7] dark:border-cyan-500/30 dark:bg-cyan-500/12 dark:text-[#22D3EE]">
            <FileDiff className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
            No assessment submitted yet
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
            Launch an assessment for{" "}
            <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">
              {repository.name}
            </span>{" "}
            in the Candidate IDE to generate a full 3-way evaluation report.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isPreparingInjection}
              onClick={() => void launchBugInjection(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0369A1] disabled:opacity-60 dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
            >
              {isPreparingInjection ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )}
              <span>Launch Sample Assessment in IDE</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Evaluating staged overlay
  if (isEvaluating || isSubmitting) {
    const activePhaseIdx = EVAL_PHASES.indexOf(evaluationPhaseText ?? EVAL_PHASES[0]);

    return (
      <div className="subtle-grid-bg flex h-[calc(100vh-3.5rem)] items-center justify-center p-6">
        <div
          role="status"
          aria-live="polite"
          className="surface-frosted flex w-full max-w-md flex-col items-center rounded-xl border border-[#E2E8F0] p-8 text-center dark:border-white/[0.08] dark:bg-[#111114]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-[#0284C7] dark:border-cyan-500/35 dark:bg-cyan-500/12 dark:text-[#22D3EE]">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
            {isSubmitting ? "Running Verification Suites" : "Generating 3-Way Evaluation Report"}
          </h2>
          <p className="mt-1.5 font-mono text-[11.5px] leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
            {evaluationPhaseText ?? EVAL_PHASES[0]}
          </p>
          <div className="mt-5 flex items-center gap-1.5">
            {EVAL_PHASES.map((phase, idx) => (
              <span
                key={phase}
                className={cn(
                  "h-1.5 w-10 rounded-full transition-colors duration-300",
                  idx <= activePhaseIdx
                    ? "bg-[#0284C7] dark:bg-[#06B6D4]"
                    : "bg-[#E2E8F0] dark:bg-white/[0.12]"
                )}
              />
            ))}
          </div>

          <p className="mt-3 font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-400">
            Elapsed: {String(elapsedSeconds).padStart(2, "0")}s
          </p>

          {!isSubmitting && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={cancelActiveAiRequest}
                className="h-8 cursor-pointer rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.14] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>

              {!demoMode && elapsedSeconds >= 10 && (
                <button
                  type="button"
                  onClick={() => void generateEvaluationReport(true)}
                  className="h-8 cursor-pointer rounded-md border border-amber-500/40 bg-amber-500/15 px-3 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-500/25 dark:border-amber-500/35 dark:text-amber-200"
                >
                  Switch to Instant Demo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Error recovery banner
  if (evaluationError) {
    return (
      <div className="subtle-grid-bg flex h-[calc(100vh-3.5rem)] items-center justify-center p-6">
        <div
          role="alert"
          className="surface-frosted w-full max-w-lg rounded-xl border border-rose-500/35 bg-white/90 p-6 dark:border-rose-500/30 dark:bg-[#111114]"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                Live AI Evaluation Unavailable
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
                {evaluationError}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void generateEvaluationReport(false)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry Live AI</span>
            </button>

            <button
              type="button"
              onClick={() => void generateEvaluationReport(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0369A1] dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Evaluate with Instant Demo Engine</span>
            </button>

            <button
              type="button"
              onClick={() => setStage("candidate")}
              className="ml-auto flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-2 text-xs text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to IDE</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Skipped submit: assessment exists, report not generated yet
  if (!evaluationReport) {
    return (
      <div className="subtle-grid-bg flex h-[calc(100vh-3.5rem)] items-center justify-center p-6">
        <div className="surface-frosted w-full max-w-md rounded-xl border border-[#E2E8F0] p-6 text-center dark:border-white/[0.08] dark:bg-[#111114]">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-[#0284C7] dark:border-cyan-500/30 dark:bg-cyan-500/12 dark:text-[#22D3EE]">
            <Play className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
            Ready to Evaluate {injectedAssessment.ticket.id}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
            Run the visible and hidden verification suites against your current workspace to generate the 3-way evaluation report.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setStage("candidate")}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to IDE</span>
            </button>
            <button
              type="button"
              onClick={() => void submitCandidateFix()}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Run Tests &amp; Generate Report</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="print-container h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#F8FAFC] dark:bg-[#09090B]">
      <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 lg:px-6">
        {/* Print-only report masthead */}
        <div className="hidden items-center justify-between border-b border-slate-300 pb-3 print:flex">
          <div>
            <p className="text-lg font-bold text-slate-900">
              {BRAND.name} Evaluation Report
            </p>
            <p className="text-xs text-slate-600">
              {repository.name} · {evaluationReport.ticketId} ·{" "}
              {new Date(evaluationReport.evaluatedAt).toLocaleString()}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600">{BRAND.version}</span>
        </div>

        <ReportHeaderHero
          report={evaluationReport}
          repository={repository}
          telemetry={telemetry}
          onBackToIde={() => setStage("candidate")}
          onNewAssessment={resetToNewAssessment}
        />

        <ThreeWayApproachGrid
          approaches={evaluationReport.approaches}
          signals={evaluationReport.signals}
        />

        <ThreeWayDiffExplorer
          injectedAssessment={injectedAssessment}
          candidateFiles={candidateFiles}
          optimalFiles={evaluationReport.optimalFiles}
          fileVerdicts={evaluationReport.fileVerdicts}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
          <RubricRadarSection rubric={evaluationReport.rubric} />
          <DebuggingTimeline
            profile={evaluationReport.debuggingProfile}
            telemetry={telemetry}
          />
        </div>

        <FollowUpQuestionsCard questions={evaluationReport.followUpQuestions} />
      </div>
    </div>
  );
}
