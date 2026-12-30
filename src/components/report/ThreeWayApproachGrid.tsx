"use client";

import { Check, GitCommitHorizontal, Layers, Sparkles, TriangleAlert } from "lucide-react";
import type { ApproachComparison, SubmissionSignals } from "@/types/assessment";

export interface ThreeWayApproachGridProps {
  approaches: ApproachComparison;
  signals: SubmissionSignals;
}

export function ThreeWayApproachGrid({
  approaches,
  signals,
}: ThreeWayApproachGridProps) {
  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Column 1: Candidate's Approach */}
      <article className="print-card surface-frosted flex flex-col rounded-xl border border-sky-500/30 bg-white/85 p-4 dark:border-cyan-500/25 dark:bg-[#111114]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/12 text-[#0284C7] dark:bg-cyan-500/15 dark:text-[#22D3EE]">
              <GitCommitHorizontal className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-[#0284C7] uppercase dark:text-[#22D3EE]">
                Candidate&apos;s Approach
              </p>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                {approaches.candidate.headline}
              </h3>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-[11px] dark:border-white/[0.08] dark:bg-[#09090B]/70">
          <span className="text-[#0F172A] dark:text-[#F4F4F5]">
            {signals.candidateModifiedPaths.length} file
            {signals.candidateModifiedPaths.length === 1 ? "" : "s"} modified
          </span>
          <span className="text-[#475569]/50 dark:text-[#A1A1AA]/40">·</span>
          <span className="text-emerald-600 dark:text-emerald-400">
            +{signals.totalAddedLines}
          </span>
          <span className="text-rose-600 dark:text-rose-400">
            -{signals.totalRemovedLines}
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#334155] dark:text-[#D4D4D8]">
          {approaches.candidate.strategySummary}
        </p>

        <div className="mt-3.5 space-y-2.5 border-t border-[#E2E8F0] pt-3 text-xs dark:border-white/[0.06]">
          <div>
            <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              Strengths
            </p>
            <ul className="space-y-1">
              {approaches.candidate.strengths.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-snug text-[#334155] dark:text-[#D4D4D8]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-400">
              Trade-offs / Gaps
            </p>
            <ul className="space-y-1">
              {approaches.candidate.gaps.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-snug text-[#334155] dark:text-[#D4D4D8]">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </article>

      {/* Column 2: Actual Approach (Original Repo) */}
      <article className="print-card surface-frosted flex flex-col rounded-xl border border-[#E2E8F0] bg-white/85 p-4 dark:border-white/[0.1] dark:bg-[#111114]">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#475569] dark:bg-[#18181B] dark:text-[#A1A1AA]">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
              Actual Approach (Original Repo)
            </p>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
              {approaches.actual.headline}
            </h3>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#334155] dark:text-[#D4D4D8]">
          {approaches.actual.approachSummary}
        </p>

        <div className="mt-3.5 space-y-2.5 border-t border-[#E2E8F0] pt-3 text-xs dark:border-white/[0.06]">
          <div>
            <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
              Inherent Strengths
            </p>
            <ul className="space-y-1">
              {approaches.actual.strengths.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-snug text-[#334155] dark:text-[#D4D4D8]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#475569] dark:text-[#A1A1AA]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-rose-700 uppercase dark:text-rose-400">
              Latent Fragilities
            </p>
            <ul className="space-y-1">
              {approaches.actual.fragilities.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-snug text-[#334155] dark:text-[#D4D4D8]">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </article>

      {/* Column 3: Optimal Approach (Best Practice) */}
      <article className="print-card surface-frosted flex flex-col rounded-xl border border-emerald-500/30 bg-white/85 p-4 dark:border-emerald-500/25 dark:bg-[#111114]">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              Optimal Approach (Best Practice)
            </p>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
              {approaches.optimal.headline}
            </h3>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#334155] dark:text-[#D4D4D8]">
          {approaches.optimal.architectureSummary}
        </p>

        <div className="mt-3.5 flex-1 space-y-2.5 border-t border-[#E2E8F0] pt-3 text-xs dark:border-white/[0.06]">
          <div>
            <p className="mb-1 text-[10.5px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
              Key Improvements
            </p>
            <ul className="space-y-1">
              {approaches.optimal.improvements.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-snug text-[#334155] dark:text-[#D4D4D8]">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-md border border-emerald-500/20 bg-emerald-500/[0.06] p-2 text-[11px] leading-relaxed text-[#1E293B] dark:text-[#E4E4E7]">
            <span className="font-semibold text-emerald-700 dark:text-emerald-300">
              Long-Term Resilience:{" "}
            </span>
            {approaches.optimal.whyItScales}
          </div>
        </div>
      </article>
    </section>
  );
}
