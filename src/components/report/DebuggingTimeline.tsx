"use client";

import {
  Activity,
  CheckCircle2,
  Eye,
  FileEdit,
  Lightbulb,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Send,
  Timer,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  CandidateTelemetry,
  DebuggingProfile,
  TelemetryEvent,
} from "@/types/assessment";

function formatOffset(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function EventIcon({ event }: { event: TelemetryEvent }) {
  switch (event.type) {
    case "file_opened":
      return <Eye className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />;
    case "file_edited":
      return <FileEdit className="h-3.5 w-3.5 text-amber-500" />;
    case "tests_run":
      return event.detail?.startsWith("0/") || event.detail?.includes("Compile error") ? (
        <XCircle className="h-3.5 w-3.5 text-rose-500" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
      );
    case "hint_revealed":
      return <Lightbulb className="h-3.5 w-3.5 text-amber-500" />;
    case "file_reset":
    case "all_files_reset":
      return <RotateCcw className="h-3.5 w-3.5 text-purple-500" />;
    case "timer_paused":
    case "timer_expired":
      return <PauseCircle className="h-3.5 w-3.5 text-rose-500" />;
    case "timer_resumed":
      return <PlayCircle className="h-3.5 w-3.5 text-emerald-500" />;
    case "session_submitted":
      return <Send className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#22D3EE]" />;
    default:
      return <Activity className="h-3.5 w-3.5 text-[#475569] dark:text-[#A1A1AA]" />;
  }
}

function eventLabel(event: TelemetryEvent): string {
  switch (event.type) {
    case "session_started":
      return "Session started";
    case "file_opened":
      return "Opened file";
    case "file_edited":
      return "Edited source";
    case "file_reset":
      return "Reset file";
    case "all_files_reset":
      return "Reset workspace";
    case "tests_run":
      return "Executed tests";
    case "hint_revealed":
      return "Hint revealed";
    case "timer_paused":
      return "Timer paused";
    case "timer_resumed":
      return "Timer resumed";
    case "timer_expired":
      return "Time limit expired";
    case "session_submitted":
      return "Submission finalized";
  }
}

export interface DebuggingTimelineProps {
  profile: DebuggingProfile;
  telemetry: CandidateTelemetry;
}

export function DebuggingTimeline({
  profile,
  telemetry,
}: DebuggingTimelineProps) {
  const visibleRuns = telemetry.testRuns.filter((r) => r.kind === "visible").length;

  // Condense consecutive duplicate file_opened clicks and cap nicely for readability
  const condensedEvents = telemetry.timelineEvents.slice(-18);

  return (
    <section className="print-card surface-frosted flex flex-col rounded-xl border border-[#E2E8F0] p-5 dark:border-white/[0.08] dark:bg-[#111114]">
      {/* Debugging Persona Header */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F4F4F5]">
            Debugging Journey Timeline
          </h2>
          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:border-cyan-500/30 dark:bg-cyan-500/12 dark:text-cyan-300">
            {profile.persona}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
          {profile.insight}
        </p>
      </div>

      {/* Telemetry KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-white/[0.08] dark:bg-[#09090B]/60">
          <span className="flex items-center gap-1 text-[10px] font-medium text-[#475569] uppercase dark:text-[#A1A1AA]">
            <Timer className="h-3 w-3" />
            <span>Time to First Edit</span>
          </span>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
            {telemetry.timeToFirstEditSeconds !== null
              ? formatOffset(telemetry.timeToFirstEditSeconds)
              : "—"}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-white/[0.08] dark:bg-[#09090B]/60">
          <span className="text-[10px] font-medium text-[#475569] uppercase dark:text-[#A1A1AA]">
            Files Read Pre-Edit
          </span>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
            {telemetry.filesInspectedBeforeFirstEdit.length}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-white/[0.08] dark:bg-[#09090B]/60">
          <span className="text-[10px] font-medium text-[#475569] uppercase dark:text-[#A1A1AA]">
            Test Runs
          </span>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
            {visibleRuns}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-white/[0.08] dark:bg-[#09090B]/60">
          <span className="text-[10px] font-medium text-[#475569] uppercase dark:text-[#A1A1AA]">
            Hints Revealed
          </span>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
            {telemetry.hintsRevealed.length}/3
          </p>
        </div>
      </div>

      {/* Vertical chronological milestone timeline */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {condensedEvents.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
            No milestone telemetry captured for this session.
          </p>
        ) : (
          <ol className="relative ml-2.5 space-y-3 border-l border-[#E2E8F0] pl-5 dark:border-white/[0.1]">
            {condensedEvents.map((event) => {
              const isTestRun = event.type === "tests_run" && event.detail;
              const testFailed =
                isTestRun &&
                (event.detail!.includes("Compile error") ||
                  !/^(\d+)\/\1\b/.test(event.detail!));

              return (
                <li key={event.id} className="relative text-xs">
                  <span className="absolute -left-[29px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#E2E8F0] bg-white dark:border-white/[0.12] dark:bg-[#18181B]">
                    <EventIcon event={event} />
                  </span>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">
                      {eventLabel(event)}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[#475569] dark:text-[#A1A1AA]">
                      {formatOffset(event.elapsedSeconds)}
                    </span>
                  </div>

                  {event.path && (
                    <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#475569] dark:text-[#A1A1AA]">
                      {event.path}
                    </p>
                  )}

                  {event.detail && (
                    <p
                      className={cn(
                        "mt-0.5 text-[11px]",
                        isTestRun
                          ? testFailed
                            ? "font-mono text-rose-600 dark:text-rose-400"
                            : "font-mono text-emerald-600 dark:text-emerald-400"
                          : "text-[#475569] dark:text-[#A1A1AA]"
                      )}
                    >
                      {event.detail}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
