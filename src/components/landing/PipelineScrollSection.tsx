"use client";

import * as React from "react";
import { Folder, FileCode2, GitCompareArrows, Radar } from "lucide-react";

function FileTreeMicroVisual() {
  return (
    <div className="rounded-lg border border-white/[0.08] bg-black/55 p-3 font-mono text-[11px] text-zinc-300">
      <div className="mb-2 flex items-center justify-between border-b border-white/[0.07] pb-2">
        <span className="text-zinc-400">repo-index</span>
        <div className="flex items-center gap-1.5">
          <span className="rounded border border-cyan-400/30 bg-cyan-500/10 px-1.5 py-0.5 text-[9.5px] text-cyan-300">
            Code Only
          </span>
          <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[9.5px] text-zinc-400 tabular-nums">
            142 indexed
          </span>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-zinc-400">
          <Folder className="h-3.5 w-3.5 text-cyan-400/80" />
          <span>src/</span>
        </div>
        <div className="flex items-center justify-between pl-4">
          <span className="flex items-center gap-1.5 text-white">
            <FileCode2 className="h-3 w-3 text-emerald-400" />
            engine.c
          </span>
          <span className="text-[10px] text-emerald-400">hydrated</span>
        </div>
        <div className="flex items-center justify-between pl-4">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <FileCode2 className="h-3 w-3 text-cyan-300" />
            discountEngine.ts
          </span>
          <span className="text-[10px] text-zinc-500">4.2 KB</span>
        </div>
        <div className="flex items-center gap-2 pt-0.5 text-zinc-400">
          <Folder className="h-3.5 w-3.5 text-teal-400/80" />
          <span>include/</span>
        </div>
        <div className="flex items-center justify-between pl-4">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <FileCode2 className="h-3 w-3 text-zinc-500" />
            engine.h
          </span>
          <span className="text-[10px] text-zinc-600">lazy</span>
        </div>
      </div>
    </div>
  );
}

function DiffHunkMicroVisual() {
  return (
    <div className="rounded-lg border border-white/[0.08] bg-black/55 p-3 font-mono text-[11px]">
      <div className="mb-2 flex items-center justify-between border-b border-white/[0.07] pb-2 text-[10px]">
        <span className="inline-flex items-center gap-1.5 text-cyan-300">
          <GitCompareArrows className="h-3 w-3" />
          discountEngine.ts ↔ cartCalculator.ts
        </span>
        <span className="text-zinc-500">2 hunks</span>
      </div>
      <div className="space-y-1 leading-relaxed tabular-nums">
        <div className="rounded-r border-l-2 border-rose-500 bg-rose-500/12 px-2 py-0.5 text-rose-200">
          - const cut = Math.round(running * pct);
        </div>
        <div className="rounded-r border-l-2 border-emerald-400 bg-emerald-500/12 px-2 py-0.5 text-emerald-200">
          + const cut = Math.floor(subtotalCents * pct);
        </div>
        <div className="px-2 py-0.5 text-zinc-500">
          @@ cartCalculator.ts:42 @@
        </div>
        <div className="rounded-r border-l-2 border-cyan-400 bg-cyan-500/10 px-2 py-0.5 text-cyan-200">
          + hiddenTest: 4 assertions generated
        </div>
      </div>
    </div>
  );
}

function RadarMicroVisual() {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-white/[0.08] bg-black/55 p-3">
      <svg
        width="108"
        height="108"
        viewBox="0 0 120 120"
        className="shrink-0"
        aria-label="4-axis engineering rubric radar"
      >
        {[0.25, 0.5, 0.75, 1].map((scale) => {
          const r = 42 * scale;
          return (
            <polygon
              key={scale}
              points={`60,${60 - r} ${60 + r},60 60,${60 + r} ${60 - r},60`}
              fill="none"
              stroke="rgba(255,255,255,0.11)"
              strokeWidth="1"
            />
          );
        })}
        <line
          x1="60"
          y1="18"
          x2="60"
          y2="102"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        <line
          x1="18"
          y1="60"
          x2="102"
          y2="60"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        <polygon
          points="60,21 98,60 60,96 24,60"
          fill="rgba(16,242,180,0.2)"
          stroke="#22D3EE"
          strokeWidth="1.75"
        />
        <circle cx="60" cy="21" r="2.8" fill="#10F2B4" />
        <circle cx="98" cy="60" r="2.8" fill="#22D3EE" />
        <circle cx="60" cy="96" r="2.8" fill="#10F2B4" />
        <circle cx="24" cy="60" r="2.8" fill="#22D3EE" />
      </svg>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
          <Radar className="h-3 w-3" />
          94/100 · Strong Match
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-400 tabular-nums">
          <span>Root Cause: 96</span>
          <span>Blast Radius: 92</span>
          <span>Edge Cases: 95</span>
          <span>Quality: 91</span>
        </div>
      </div>
    </div>
  );
}

const STAGES = [
  {
    index: "01",
    title: "Ingest",
    subtitle: "Lazy Full-Repo Indexing",
    description:
      "Index up to 1,000 polyglot files in a single GitHub tree call. Smart targeting selects real source modules—never docs or CI templates—while hydrating files on demand.",
    visual: <FileTreeMicroVisual />,
  },
  {
    index: "02",
    title: "Fracture",
    subtitle: "Surgical Multi-File Injection",
    description:
      "Generate realistic cross-file semantic faults via compact search-and-replace hunks. Every fracture ships with a symptom-only incident ticket and native hidden verification tests.",
    visual: <DiffHunkMicroVisual />,
  },
  {
    index: "03",
    title: "Evaluate",
    subtitle: "Telemetry & 3-Way Scoring",
    description:
      "Silently capture debugging chronology, test cadence, and blast radius. Compare Candidate patches side-by-side against Actual baseline and Optimal reference code.",
    visual: <RadarMicroVisual />,
  },
];

export function PipelineScrollSection() {
  return (
    <section
      id="pipeline"
      className="relative scroll-mt-20 bg-[#050508] px-5 py-24 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-14 max-w-2xl">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
            End-to-End Pipeline
          </span>
          <h2 className="mt-2.5 text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
            From Repo to Signal
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-400">
            Three deterministic stages convert any production codebase into a
            repeatable, cheat-resistant debugging assessment.
          </p>
        </div>

        {/* Scroll-scrubbed vertical glowing spine container */}
        <div className="pipeline-track relative pl-8 sm:pl-12">
          {/* Static dim track */}
          <div
            aria-hidden="true"
            className="absolute bottom-2 left-[11px] top-2 w-[2px] bg-white/[0.08] sm:left-[15px]"
          />
          {/* Scrubbed glowing cyan-emerald spine */}
          <div
            aria-hidden="true"
            className="pipeline-spine absolute bottom-2 left-[11px] top-2 w-[2px] origin-top bg-gradient-to-b from-cyan-400 via-teal-400 to-emerald-400 shadow-[0_0_16px_rgba(34,211,238,0.45)] sm:left-[15px]"
          />

          <div className="space-y-8">
            {STAGES.map((stage) => (
              <div
                key={stage.index}
                className="pipeline-step relative grid grid-cols-1 items-center gap-5 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-5 backdrop-blur-xl transition-colors hover:border-teal-400/35 sm:p-6 lg:grid-cols-12"
              >
                {/* Glowing node dot */}
                <span
                  aria-hidden="true"
                  className="absolute -left-[27px] top-7 h-3.5 w-3.5 rounded-full border-2 border-cyan-300 bg-[#050508] shadow-[0_0_16px_rgba(16,242,180,0.75)] sm:-left-[39px]"
                />

                <div className="lg:col-span-6">
                  <div className="flex items-center gap-2.5 font-mono text-xs">
                    <span className="rounded border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 font-semibold text-cyan-300">
                      {stage.index}
                    </span>
                    <span className="font-semibold text-white">
                      {stage.title}
                    </span>
                    <span className="text-zinc-500">—</span>
                    <span className="text-emerald-300/90">{stage.subtitle}</span>
                  </div>
                  <p className="mt-3 text-[14px] leading-relaxed text-zinc-400">
                    {stage.description}
                  </p>
                </div>

                <div className="lg:col-span-6">{stage.visual}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
