"use client";

import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  Lock,
  Monitor,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";
import type { IncidentTicket } from "@/types/assessment";

const SEVERITY_STYLES: Record<IncidentTicket["severity"], string> = {
  "P1 Critical":
    "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/12 dark:text-rose-300",
  "P2 High":
    "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-300",
  "P3 Medium":
    "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:border-cyan-500/35 dark:bg-cyan-500/12 dark:text-cyan-300",
};

export function IncidentTicketPanel() {
  const ticket = useAssessmentStore((s) => s.injectedAssessment?.ticket ?? null);
  const hintsRevealed = useAssessmentStore((s) => s.candidateTelemetry.hintsRevealed);
  const revealHint = useAssessmentStore((s) => s.revealHint);

  if (!ticket) return null;

  const nextHintIndex = ticket.progressiveHints.findIndex(
    (_, idx) => !hintsRevealed.includes(idx)
  );
  const totalHints = ticket.progressiveHints.length;

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
      {/* Header badge & title */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-[#E2E8F0] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#0F172A] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5]">
            {ticket.id}
          </span>
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
              SEVERITY_STYLES[ticket.severity]
            )}
          >
            {ticket.severity}
          </span>
        </div>

        <h2 className="mt-2 text-[13.5px] leading-snug font-semibold tracking-tight text-[#0F172A] dark:text-[#F4F4F5]">
          {ticket.title}
        </h2>

        <div className="mt-2.5 space-y-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569] dark:border-white/[0.08] dark:bg-[#09090B]/70 dark:text-[#A1A1AA]">
          <div className="flex items-center gap-1.5">
            <User className="h-3 w-3 shrink-0 opacity-70" />
            <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">Reported by:</span>
            <span className="truncate">{ticket.reportedBy}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Monitor className="h-3 w-3 shrink-0 opacity-70" />
            <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">Environment:</span>
            <span className="truncate font-mono text-[10.5px]">{ticket.environment}</span>
          </div>
        </div>
      </div>

      {/* Summary */}
      <section>
        <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
          Incident Summary
        </h3>
        <p className="leading-relaxed text-[#334155] dark:text-[#D4D4D8]">
          {ticket.summary}
        </p>
      </section>

      {/* Reproduction Steps */}
      {ticket.reproductionSteps.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            Reproduction Steps
          </h3>
          <ol className="space-y-1.5">
            {ticket.reproductionSteps.map((step, index) => (
              <li key={index} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-[10px] font-semibold text-[#475569] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                  {index + 1}
                </span>
                <span className="text-[#334155] dark:text-[#D4D4D8]">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Expected vs Actual */}
      <section className="space-y-2">
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/[0.07]">
          <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold text-emerald-700 uppercase dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Expected Behavior</span>
          </div>
          <p className="leading-relaxed text-[#1E293B] dark:text-[#E4E4E7]">
            {ticket.expectedBehavior}
          </p>
        </div>

        <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] p-2.5 dark:border-rose-500/20 dark:bg-rose-500/[0.07]">
          <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold text-rose-700 uppercase dark:text-rose-300">
            <AlertCircle className="h-3.5 w-3.5" />
            <span>Actual Behavior</span>
          </div>
          <p className="leading-relaxed text-[#1E293B] dark:text-[#E4E4E7]">
            {ticket.actualBehavior}
          </p>
        </div>
      </section>

      {/* Acceptance Criteria */}
      {ticket.acceptanceCriteria.length > 0 && (
        <section>
          <h3 className="mb-1.5 text-[10.5px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            Acceptance Criteria
          </h3>
          <ul className="space-y-1.5">
            {ticket.acceptanceCriteria.map((criterion, index) => (
              <li key={index} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0284C7] dark:bg-[#06B6D4]" />
                <span className="text-[#334155] dark:text-[#D4D4D8]">{criterion}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Progressive Hints */}
      <section className="rounded-lg border border-amber-500/25 bg-amber-500/[0.05] p-3 dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-300">
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Progressive Hints</span>
          </div>
          <span className="font-mono text-[10px] text-amber-700/80 dark:text-amber-300/80">
            {hintsRevealed.length}/{totalHints} used
          </span>
        </div>

        <div className="space-y-2">
          {ticket.progressiveHints.map((hint, idx) => {
            const unlocked = hintsRevealed.includes(idx);
            const isNext = idx === nextHintIndex;

            if (unlocked) {
              return (
                <div
                  key={idx}
                  className="rounded-md border border-amber-500/25 bg-white/85 p-2 text-[11.5px] leading-relaxed text-[#0F172A] dark:border-amber-500/20 dark:bg-[#111114] dark:text-[#F4F4F5]"
                >
                  <div className="mb-0.5 font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    Hint {idx + 1}
                  </div>
                  <p>{hint}</p>
                </div>
              );
            }

            if (isNext) {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => revealHint(idx)}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-[11.5px] font-medium text-amber-800 transition-colors hover:bg-amber-500/20 dark:border-amber-500/30 dark:text-amber-200"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>
                    Reveal Hint {idx + 1} of {totalHints}
                  </span>
                </button>
              );
            }

            return (
              <div
                key={idx}
                className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-[#CBD5E1] px-3 py-1.5 text-[11px] text-[#475569]/70 dark:border-white/[0.1] dark:text-[#A1A1AA]/60"
              >
                <Lock className="h-3 w-3" />
                <span>Hint {idx + 1} locked</span>
              </div>
            );
          })}
        </div>

        <p className="mt-2 text-[10.5px] text-[#475569]/80 dark:text-[#A1A1AA]/75">
          Hint reveals are logged silently in assessment telemetry.
        </p>
      </section>
    </div>
  );
}
