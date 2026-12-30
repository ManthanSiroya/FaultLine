"use client";

import * as React from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  Lightbulb,
  Printer,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  CandidateTelemetry,
  EvaluationReport,
  HiringSignal,
  Repository,
} from "@/types/assessment";

const SIGNAL_META: Record<
  HiringSignal,
  { label: string; badgeClass: string; ringStroke: string; textClass: string }
> = {
  strong_match: {
    label: "Strong Match",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    ringStroke: "stroke-emerald-500",
    textClass: "text-emerald-600 dark:text-emerald-400",
  },
  solid_fix: {
    label: "Solid Fix",
    badgeClass:
      "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:border-cyan-500/35 dark:bg-cyan-500/12 dark:text-cyan-300",
    ringStroke: "stroke-[#0284C7] dark:stroke-[#06B6D4]",
    textClass: "text-[#0284C7] dark:text-[#22D3EE]",
  },
  partial_fix: {
    label: "Partial Fix",
    badgeClass:
      "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    ringStroke: "stroke-amber-500",
    textClass: "text-amber-600 dark:text-amber-400",
  },
  needs_review: {
    label: "Needs Review",
    badgeClass:
      "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    ringStroke: "stroke-rose-500",
    textClass: "text-rose-600 dark:text-rose-400",
  },
};

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface ReportHeaderHeroProps {
  report: EvaluationReport;
  repository: Repository;
  telemetry: CandidateTelemetry;
  onBackToIde: () => void;
  onNewAssessment: () => void;
}

export function ReportHeaderHero({
  report,
  repository,
  telemetry,
  onBackToIde,
  onNewAssessment,
}: ReportHeaderHeroProps) {
  const meta = SIGNAL_META[report.hiringSignal];
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, report.overallScore));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const visibleOk =
    report.visibleTestsTotal > 0 && report.visibleTestsPassed === report.visibleTestsTotal;
  const hiddenOk =
    report.hiddenTestsTotal > 0 && report.hiddenTestsPassed === report.hiddenTestsTotal;

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        repository: {
          id: repository.id,
          name: repository.name,
          domainTag: repository.domainTag,
        },
        report,
        telemetry: {
          elapsedSeconds: telemetry.elapsedSeconds,
          timeToFirstEditSeconds: telemetry.timeToFirstEditSeconds,
          filesInspectedBeforeFirstEdit: telemetry.filesInspectedBeforeFirstEdit,
          hintsRevealed: telemetry.hintsRevealed,
          testRuns: telemetry.testRuns,
        },
      },
      null,
      2
    );

    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `faultline-report-${report.ticketId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="print-card surface-frosted rounded-xl border border-[#E2E8F0] p-5 dark:border-white/[0.08] dark:bg-[#111114]">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        {/* Left: Score Ring + Summary */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center">
          {/* Circular SVG Overall Score Gauge */}
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="7"
                className="stroke-[#E2E8F0] dark:stroke-white/[0.08]"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className={cn("transition-all duration-700", meta.ringStroke)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={cn(
                  "font-mono text-2xl font-bold tracking-tight tabular-nums",
                  meta.textClass
                )}
              >
                {report.overallScore}
              </span>
              <span className="font-mono text-[9.5px] font-medium text-[#475569] uppercase dark:text-[#A1A1AA]">
                / 100
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  meta.badgeClass
                )}
              >
                {meta.label}
              </span>

              <span className="rounded border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#0F172A] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5]">
                {report.ticketId}
              </span>

              <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                {repository.name}
              </span>

              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                  report.sourceMode === "live_ai"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    report.sourceMode === "live_ai" ? "bg-emerald-500" : "bg-amber-500"
                  )}
                />
                <span>{report.sourceMode === "live_ai" ? "Live AI" : "Instant Demo"}</span>
              </span>
            </div>

            <p className="mt-2.5 max-w-3xl text-[13.5px] leading-relaxed text-[#1E293B] dark:text-[#E4E4E7]">
              {report.executiveSummary}
            </p>
          </div>
        </div>

        {/* Right: Action cluster */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            onClick={onBackToIde}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to IDE</span>
          </button>

          <button
            type="button"
            onClick={onNewAssessment}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0369A1] dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>New Assessment</span>
          </button>
        </div>
      </div>

      {/* Bottom metrics bar */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3.5 dark:border-white/[0.08]">
        <span
          className={cn(
            "flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs font-medium tabular-nums",
            visibleOk
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          )}
        >
          {visibleOk ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <XCircle className="h-3.5 w-3.5" />
          )}
          <span>
            Visible Tests: {report.visibleTestsPassed}/{report.visibleTestsTotal}
          </span>
        </span>

        <span
          className={cn(
            "flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs font-medium tabular-nums",
            hiddenOk
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          )}
        >
          {hiddenOk ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <XCircle className="h-3.5 w-3.5" />
          )}
          <span>
            Hidden Verification: {report.hiddenTestsPassed}/{report.hiddenTestsTotal}
          </span>
        </span>

        <span className="flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-xs text-[#0F172A] tabular-nums dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#F4F4F5]">
          <Clock className="h-3.5 w-3.5 text-[#475569] dark:text-[#A1A1AA]" />
          <span>Elapsed: {formatDuration(telemetry.elapsedSeconds)}</span>
        </span>

        <span className="flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-xs text-[#0F172A] tabular-nums dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#F4F4F5]">
          <FileCode2 className="h-3.5 w-3.5 text-[#475569] dark:text-[#A1A1AA]" />
          <span>
            Modified: {report.signals.candidateModifiedPaths.length}{" "}
            {report.signals.candidateModifiedPaths.length === 1 ? "file" : "files"}
          </span>
        </span>

        <span
          className={cn(
            "flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums",
            telemetry.hintsRevealed.length > 0
              ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#F4F4F5]"
          )}
        >
          <Lightbulb className="h-3.5 w-3.5" />
          <span>
            Hints Used: {telemetry.hintsRevealed.length}/3
            {report.hintPenaltyApplied > 0 ? ` (-${report.hintPenaltyApplied}pt)` : ""}
          </span>
        </span>
      </div>
    </section>
  );
}
