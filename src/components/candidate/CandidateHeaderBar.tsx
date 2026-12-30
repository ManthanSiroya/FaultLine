"use client";

import * as React from "react";
import {
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface CandidateHeaderBarProps {
  modifiedCount: number;
  onRunTests: () => void;
  onSubmit: () => void;
}

const AssessmentTimerChip = React.memo(function AssessmentTimerChip() {
  const elapsedSeconds = useAssessmentStore((s) => s.candidateTelemetry.elapsedSeconds);
  const timeLimitSeconds = useAssessmentStore((s) => s.candidateTelemetry.timeLimitSeconds);
  const submittedAt = useAssessmentStore((s) => s.candidateTelemetry.submittedAt);
  const timerPaused = useAssessmentStore((s) => s.timerPaused);
  const timeExpired = useAssessmentStore((s) => s.timeExpired);
  const toggleTimerPaused = useAssessmentStore((s) => s.toggleTimerPaused);

  const isTimed = timeLimitSeconds !== null;
  const remainingSeconds = isTimed ? Math.max(0, timeLimitSeconds - elapsedSeconds) : 0;
  const isCriticalTime = isTimed && remainingSeconds <= 60;
  const isWarningTime = isTimed && remainingSeconds <= 300 && remainingSeconds > 60;

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <div
        className={cn(
          "flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors",
          isCriticalTime || timeExpired
            ? "animate-pulse border-rose-500/40 bg-rose-500/10 text-rose-700 dark:border-rose-500/40 dark:text-rose-300"
            : isWarningTime
              ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:border-amber-500/35 dark:text-amber-300"
              : "border-[#E2E8F0] bg-white text-[#0F172A] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#F4F4F5]"
        )}
      >
        <Timer className="h-3.5 w-3.5 shrink-0 opacity-80" />
        <span>
          {isTimed
            ? formatClock(remainingSeconds)
            : `Elapsed ${formatClock(elapsedSeconds)}`}
        </span>
      </div>

      {isTimed && !timeExpired && submittedAt === null && (
        <button
          type="button"
          onClick={toggleTimerPaused}
          title={timerPaused ? "Resume timer" : "Pause timer"}
          aria-label={timerPaused ? "Resume assessment timer" : "Pause assessment timer"}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-white/[0.08] dark:hover:text-[#F4F4F5]"
        >
          {timerPaused ? (
            <Play className="h-3.5 w-3.5" />
          ) : (
            <Pause className="h-3.5 w-3.5" />
          )}
        </button>
      )}
    </div>
  );
});

export function CandidateHeaderBar({
  modifiedCount,
  onRunTests,
  onSubmit,
}: CandidateHeaderBarProps) {
  const ticketId = useAssessmentStore((s) => s.injectedAssessment?.ticket.id ?? null);
  const ticketTitle = useAssessmentStore((s) => s.injectedAssessment?.ticket.title ?? "");
  const isRunningTests = useAssessmentStore((s) => s.isRunningTests);
  const isSubmitting = useAssessmentStore((s) => s.isSubmitting);
  const resetAllCandidateFiles = useAssessmentStore((s) => s.resetAllCandidateFiles);

  const [confirmingReset, setConfirmingReset] = React.useState(false);

  React.useEffect(() => {
    if (!confirmingReset) return;
    const timer = window.setTimeout(() => setConfirmingReset(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmingReset]);

  if (!ticketId) return null;

  return (
    <div className="surface-frosted flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 dark:border-white/[0.08] dark:bg-[#111114]/95">
      {/* Left: Ticket badge + title + modified count */}
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="shrink-0 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-700 dark:border-cyan-500/30 dark:bg-cyan-500/12 dark:text-cyan-300">
          {ticketId}
        </span>
        <span className="hidden min-w-0 truncate text-xs font-medium text-[#0F172A] md:inline dark:text-[#F4F4F5]">
          {ticketTitle}
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums",
            modifiedCount > 0
              ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              : "border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]"
          )}
        >
          {modifiedCount} modified
        </span>
      </div>

      {/* Center: Isolated live countdown / elapsed timer */}
      <AssessmentTimerChip />

      {/* Right: Telemetry status + Run Tests + Reset All + Submit CTA */}
      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 xl:flex dark:border-emerald-500/25 dark:text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <span>Telemetry Active</span>
        </span>

        <button
          type="button"
          onClick={onRunTests}
          disabled={isRunningTests || isSubmitting}
          title="Run test suite (Ctrl/Cmd + Enter)"
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
        >
          {isRunningTests ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
          ) : (
            <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          )}
          <span>Run Tests</span>
          <kbd className="hidden rounded border border-[#E2E8F0] bg-[#F1F5F9] px-1 py-0.5 font-mono text-[9.5px] text-[#475569] sm:inline-block dark:border-white/[0.08] dark:bg-[#09090B] dark:text-[#A1A1AA]">
            ⌘↵
          </kbd>
        </button>

        {confirmingReset ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                resetAllCandidateFiles();
                setConfirmingReset(false);
              }}
              className="cursor-pointer rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-500/25 dark:text-rose-300"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="cursor-pointer rounded-md px-1.5 py-1.5 text-xs text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={modifiedCount === 0 || isSubmitting}
            onClick={() => setConfirmingReset(true)}
            className="hidden cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40 sm:flex dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:bg-white/[0.08] dark:hover:text-[#F4F4F5]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset All</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-55 dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Evaluating…</span>
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Submit Fix &amp; Evaluate</span>
              <span className="sm:hidden">Submit</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
