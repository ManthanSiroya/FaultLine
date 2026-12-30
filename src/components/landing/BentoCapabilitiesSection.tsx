"use client";

import * as React from "react";
import {
  Activity,
  Check,
  Cpu,
  FileJson,
  GitCompare,
  Printer,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

const DIFF_LENSES = [
  "Buggy → Candidate",
  "Candidate vs. Actual",
  "Candidate vs. Optimal",
  "Actual vs. Optimal",
];

const TIMELINE_EVENTS = [
  { time: "00:00", label: "Ticket opened", detail: "PAY-418", tone: "text-zinc-300" },
  { time: "00:48", label: "Read 3 files", detail: "pre-edit", tone: "text-cyan-300" },
  { time: "02:14", label: "First edit", detail: "discountEngine.ts", tone: "text-amber-300" },
  { time: "04:05", label: "Tests 9/9", detail: "hidden + visible", tone: "text-emerald-300" },
];

export function BentoCapabilitiesSection() {
  return (
    <section
      id="architecture"
      className="relative scroll-mt-20 bg-[#050508] px-5 py-24 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-12 max-w-2xl">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Platform Architecture
          </span>
          <h2 className="mt-2.5 text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
            Built for Real Codebases
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-400">
            Every layer mirrors how senior engineers actually read, diagnose,
            patch, and verify production systems.
          </p>
        </div>

        <div className="bento-grid grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* Card 1: Traditional Interviews vs. FaultLine */}
          <article className="bento-card rounded-2xl border border-white/[0.09] bg-white/[0.03] p-6 backdrop-blur-xl transition-colors hover:border-teal-400/35 md:col-span-7">
            <h3 className="text-[17px] font-semibold tracking-tight text-white">
              Traditional Interviews vs. FaultLine
            </h3>
            <p className="mt-1.5 text-[13.5px] text-zinc-400">
              Replace memorized puzzle patterns with verifiable engineering judgment.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-black/45 p-4">
                <div className="mb-2.5 font-mono text-[10.5px] uppercase tracking-wider text-zinc-500">
                  Algorithm Trivia
                </div>
                <ul className="space-y-2 text-[12.5px] text-zinc-400">
                  <li className="flex items-center gap-2">
                    <X className="h-3.5 w-3.5 shrink-0 text-rose-400/80" />
                    Single blank-file sandbox
                  </li>
                  <li className="flex items-center gap-2">
                    <X className="h-3.5 w-3.5 shrink-0 text-rose-400/80" />
                    Zero cross-file dependencies
                  </li>
                  <li className="flex items-center gap-2">
                    <X className="h-3.5 w-3.5 shrink-0 text-rose-400/80" />
                    Binary pass/fail signal
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.05] p-4">
                <div className="mb-2.5 font-mono text-[10.5px] uppercase tracking-wider text-emerald-300">
                  FaultLine Workspace
                </div>
                <ul className="space-y-2 text-[12.5px] text-zinc-200">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    Multi-file repo navigation
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    Cross-module root-cause tracing
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    Blast-radius &amp; optimal scoring
                  </li>
                </ul>
              </div>
            </div>
          </article>

          {/* Card 2: Dual Verification Engine */}
          <article className="bento-card rounded-2xl border border-white/[0.09] bg-white/[0.03] p-6 backdrop-blur-xl transition-colors hover:border-teal-400/35 md:col-span-5">
            <h3 className="text-[17px] font-semibold tracking-tight text-white">
              Dual Verification Engine
            </h3>
            <p className="mt-1.5 text-[13.5px] text-zinc-400">
              Fast, isolated test execution with zero Docker overhead.
            </p>

            <div className="mt-5 space-y-2.5">
              <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/[0.06] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-white">
                    <Zap className="h-3.5 w-3.5 text-cyan-300" />
                    Offline Vitest Worker
                  </span>
                  <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 tabular-nums">
                    &lt;100ms
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-zinc-400">
                  In-browser TS/JS transpiler &amp; virtual module shim
                </p>
              </div>

              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-white">
                    <Cpu className="h-3.5 w-3.5 text-emerald-300" />
                    AI Polyglot Verifier
                  </span>
                  <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    0 Docker
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-zinc-400">
                  C · C++ · Python · Go · Rust · Java
                </p>
              </div>
            </div>
          </article>

          {/* Card 3: Silent Debugging Telemetry */}
          <article className="bento-card rounded-2xl border border-white/[0.09] bg-white/[0.03] p-6 backdrop-blur-xl transition-colors hover:border-teal-400/35 md:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[17px] font-semibold tracking-tight text-white">
                Silent Debugging Telemetry
              </h3>
              <Activity className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1.5 text-[13.5px] text-zinc-400">
              Chronological evidence of how candidates reach a working fix.
            </p>

            <div className="relative mt-5 space-y-2.5 pl-4">
              <div
                aria-hidden="true"
                className="absolute bottom-2 left-[5px] top-2 w-px bg-white/[0.12]"
              />
              {TIMELINE_EVENTS.map((ev) => (
                <div
                  key={ev.time}
                  className="relative flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-black/45 px-3 py-2 font-mono text-[11px] tabular-nums"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[15px] h-2 w-2 rounded-full border border-white/30 bg-[#050508]"
                  />
                  <div className="flex items-center gap-2.5">
                    <span className="text-zinc-500">{ev.time}</span>
                    <span className={ev.tone}>{ev.label}</span>
                  </div>
                  <span className="text-[10px] text-zinc-500">{ev.detail}</span>
                </div>
              ))}
            </div>
          </article>

          {/* Card 4: ATS-Ready 3-Way Reports */}
          <article className="bento-card rounded-2xl border border-white/[0.09] bg-white/[0.03] p-6 backdrop-blur-xl transition-colors hover:border-teal-400/35 md:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[17px] font-semibold tracking-tight text-white">
                ATS-Ready 3-Way Reports
              </h3>
              <GitCompare className="h-4 w-4 text-cyan-300" />
            </div>
            <p className="mt-1.5 text-[13.5px] text-zinc-400">
              Interactive Monaco 4-way diff lenses, tailored follow-up interview
              questions, and clean exports ready for hiring committees.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {DIFF_LENSES.map((lens, idx) => (
                <span
                  key={lens}
                  className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${
                    idx === 2
                      ? "border-emerald-400/40 bg-emerald-500/12 text-emerald-200"
                      : "border-white/[0.09] bg-black/45 text-zinc-300"
                  }`}
                >
                  {lens}
                </span>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] pt-4">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[12px] text-zinc-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                3 Code-Anchored Questions
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[12px] text-zinc-200">
                <FileJson className="h-3.5 w-3.5 text-emerald-300" />
                Export JSON
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[12px] text-zinc-200">
                <Printer className="h-3.5 w-3.5 text-zinc-300" />
                Print / PDF
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
