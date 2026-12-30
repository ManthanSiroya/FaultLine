"use client";

import * as React from "react";
import gsap from "gsap";
import { UserCheck } from "lucide-react";

type ApproachKey = "candidate" | "actual" | "optimal";

interface ApproachSpec {
  id: ApproachKey;
  tabLabel: string;
  verdict: string;
  verdictClass: string;
  accentBar: string;
  tradeoffs: [string, string];
  scores: {
    rootCause: number;
    blastRadius: number;
    edgeCases: number;
    maintainability: number;
  };
  codeLines: Array<{ num: string; text: string; tone?: "neutral" | "warn" | "good" | "muted" }>;
}

const APPROACHES: Record<ApproachKey, ApproachSpec> = {
  candidate: {
    id: "candidate",
    tabLabel: "Candidate",
    verdict: "Solid Fix · Needs Rounding Guard",
    verdictClass: "border-cyan-400/35 bg-cyan-500/15 text-cyan-300",
    accentBar: "from-cyan-400 to-amber-400",
    tradeoffs: [
      "Fixed stale subtotal base across stackable promo codes.",
      "Leaves floating-point rounding drift on sub-cent splits.",
    ],
    scores: {
      rootCause: 82,
      blastRadius: 76,
      edgeCases: 80,
      maintainability: 74,
    },
    codeLines: [
      { num: "01", text: "export function applyStackableDiscount(subtotalCents: number, promos: Promo[]) {", tone: "neutral" },
      { num: "02", text: "  let running = subtotalCents;", tone: "neutral" },
      { num: "03", text: "  for (const promo of promos) {", tone: "neutral" },
      { num: "04", text: "    // Recomputed on running total instead of original subtotal", tone: "muted" },
      { num: "05", text: "    const raw = running * (promo.percent / 100);", tone: "warn" },
      { num: "06", text: "    running = running - Math.round(raw);", tone: "warn" },
      { num: "07", text: "    if (running < 0) running = 0;", tone: "neutral" },
      { num: "08", text: "  }", tone: "neutral" },
      { num: "09", text: "  return { discountCents: subtotalCents - running, netCents: running };", tone: "neutral" },
      { num: "10", text: "}", tone: "neutral" },
    ],
  },
  actual: {
    id: "actual",
    tabLabel: "Actual (Original)",
    verdict: "Production Baseline · Verified",
    verdictClass: "border-white/[0.18] bg-white/[0.08] text-zinc-200",
    accentBar: "from-zinc-400 to-slate-300",
    tradeoffs: [
      "Enforces stackability flags and caps cumulative discount cleanly.",
      "Mutates running accumulator inline, coupling validation with math.",
    ],
    scores: {
      rootCause: 92,
      blastRadius: 100,
      edgeCases: 88,
      maintainability: 82,
    },
    codeLines: [
      { num: "01", text: "export function applyStackableDiscount(subtotalCents: number, promos: Promo[]) {", tone: "neutral" },
      { num: "02", text: "  let running = subtotalCents;", tone: "neutral" },
      { num: "03", text: "  let discountCents = 0;", tone: "neutral" },
      { num: "04", text: "  for (const promo of promos) {", tone: "neutral" },
      { num: "05", text: "    if (!promo.stackable && discountCents > 0) continue;", tone: "neutral" },
      { num: "06", text: "    const cut = Math.round(running * (promo.percent / 100));", tone: "neutral" },
      { num: "07", text: "    discountCents += Math.min(cut, running);", tone: "neutral" },
      { num: "08", text: "    running = subtotalCents - discountCents;", tone: "neutral" },
      { num: "09", text: "  }", tone: "neutral" },
      { num: "10", text: "  return { discountCents, netCents: running };", tone: "neutral" },
      { num: "11", text: "}", tone: "neutral" },
    ],
  },
  optimal: {
    id: "optimal",
    tabLabel: "Optimal (Best Practice)",
    verdict: "Optimal Reference · Immutable",
    verdictClass: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
    accentBar: "from-cyan-400 to-emerald-400",
    tradeoffs: [
      "Pure integer basis-point math eliminates float precision drift.",
      "Explicit invariant clamping protects downstream tax calculations.",
    ],
    scores: {
      rootCause: 100,
      blastRadius: 100,
      edgeCases: 100,
      maintainability: 98,
    },
    codeLines: [
      { num: "01", text: "export function applyStackableDiscount(subtotalCents: number, promos: readonly Promo[]) {", tone: "good" },
      { num: "02", text: "  const safeBase = Math.max(0, Math.trunc(subtotalCents));", tone: "good" },
      { num: "03", text: "  return promos.reduce((acc, promo) => {", tone: "good" },
      { num: "04", text: "    if (!promo.stackable && acc.discountCents > 0) return acc;", tone: "neutral" },
      { num: "05", text: "    const bps = Math.round(Math.min(100, Math.max(0, promo.percent)) * 100);", tone: "good" },
      { num: "06", text: "    const cut = Math.min(acc.netCents, Math.round((acc.netCents * bps) / 10_000));", tone: "good" },
      { num: "07", text: "    return { discountCents: acc.discountCents + cut, netCents: acc.netCents - cut };", tone: "good" },
      { num: "08", text: "  }, { discountCents: 0, netCents: safeBase });", tone: "good" },
      { num: "09", text: "}", tone: "neutral" },
    ],
  },
};

const RUBRIC_ROWS: Array<{
  key: keyof ApproachSpec["scores"];
  label: string;
}> = [
  { key: "rootCause", label: "Root Cause" },
  { key: "blastRadius", label: "Blast Radius" },
  { key: "edgeCases", label: "Edge Cases" },
  { key: "maintainability", label: "Maintainability" },
];

export function ThreeWayPreviewSection() {
  const [active, setActive] = React.useState<ApproachKey>("candidate");
  const codeContainerRef = React.useRef<HTMLDivElement>(null);
  const barRefs = React.useRef<Array<HTMLDivElement | null>>([]);
  const hasMountedRef = React.useRef(false);

  const spec = APPROACHES[active];

  React.useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const lineNodes = codeContainerRef.current?.querySelectorAll(".diff-line");
    const scores = RUBRIC_ROWS.map((row) => spec.scores[row.key]);

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      barRefs.current.forEach((bar, idx) => {
        if (bar) bar.style.width = `${scores[idx]}%`;
      });
      return;
    }

    if (prefersReduced) {
      barRefs.current.forEach((bar, idx) => {
        if (bar) bar.style.width = `${scores[idx]}%`;
      });
      return;
    }

    if (lineNodes && lineNodes.length > 0) {
      gsap.fromTo(
        lineNodes,
        { y: 6, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.25,
          stagger: 0.02,
          ease: "power2.out",
          clearProps: "transform",
        }
      );
    }

    barRefs.current.forEach((bar, idx) => {
      if (!bar) return;
      gsap.to(bar, {
        width: `${scores[idx]}%`,
        duration: 0.42,
        ease: "power3.out",
      });
    });
  }, [active, spec.scores]);

  return (
    <section
      id="comparison"
      className="relative scroll-mt-20 bg-[#050508] px-5 py-24 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-xl">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
              Interactive 3-Way Deck
            </span>
            <h2 className="mt-2.5 text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
              Compare Every Patch Side-by-Side
            </h2>
          </div>

          {/* 3-Tab Frosted Switcher */}
          <div
            role="tablist"
            aria-label="Approach comparison"
            className="inline-flex w-fit items-center gap-1 rounded-xl border border-white/[0.09] bg-white/[0.03] p-1 backdrop-blur-xl"
          >
            {(["candidate", "actual", "optimal"] as ApproachKey[]).map(
              (key) => {
                const isSelected = active === key;
                return (
                  <button
                    key={key}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    onClick={() => setActive(key)}
                    className={`rounded-lg px-3.5 py-2 text-[12.5px] font-medium transition-all ${
                      isSelected
                        ? "border border-white/[0.14] bg-white/[0.1] text-white shadow-[0_0_20px_rgba(34,211,238,0.12)]"
                        : "border border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {APPROACHES[key].tabLabel}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* 2-Column Frosted Deck */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Code pane */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.03] backdrop-blur-xl lg:col-span-7">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-black/40 px-4 py-2.5 font-mono text-[11.5px]">
              <span className="text-zinc-300">
                src/services/discountEngine.ts
              </span>
              <span className="rounded border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                {spec.tabLabel}
              </span>
            </div>

            <div
              ref={codeContainerRef}
              className="overflow-x-auto p-4 font-mono text-[12px] leading-[1.7] tabular-nums"
            >
              {spec.codeLines.map((line) => {
                const lineStyle =
                  line.tone === "warn"
                    ? "border-l-2 border-amber-400 bg-amber-500/12 text-amber-100"
                    : line.tone === "good"
                      ? "border-l-2 border-emerald-400 bg-emerald-500/10 text-emerald-100"
                      : line.tone === "muted"
                        ? "border-l-2 border-transparent text-zinc-500"
                        : "border-l-2 border-transparent text-zinc-200";

                return (
                  <div
                    key={`${active}-${line.num}`}
                    className={`diff-line flex min-w-max items-start gap-3 rounded-r px-2 ${lineStyle}`}
                  >
                    <span className="select-none text-zinc-600">{line.num}</span>
                    <code className="whitespace-pre">{line.text}</code>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Live Mini Evaluation Inspector Card */}
          <div className="flex flex-col justify-between gap-5 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-5 backdrop-blur-xl lg:col-span-5">
            <div>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${spec.verdictClass}`}
              >
                {spec.verdict}
              </span>

              <ul className="mt-4 space-y-2 text-[13px] leading-relaxed text-zinc-300">
                {spec.tradeoffs.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              {/* 4 Animated Rubric Bars */}
              <div className="mt-6 space-y-3.5">
                {RUBRIC_ROWS.map((row, idx) => {
                  const value = spec.scores[row.key];
                  return (
                    <div key={row.key}>
                      <div className="mb-1.5 flex items-center justify-between font-mono text-[11.5px] tabular-nums">
                        <span className="text-zinc-400">{row.label}</span>
                        <span className="font-semibold text-white">
                          {value}/100
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          ref={(el) => {
                            barRefs.current[idx] = el;
                          }}
                          style={{ width: `${value}%` }}
                          className={`h-full rounded-full bg-gradient-to-r ${spec.accentBar}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Debugging Persona Strip */}
            <div className="rounded-xl border border-white/[0.08] bg-black/45 px-3.5 py-3">
              <div className="flex items-center gap-2 font-mono text-[11px] text-emerald-300">
                <UserCheck className="h-3.5 w-3.5" />
                <span className="font-semibold">Methodical Investigator</span>
              </div>
              <p className="mt-1 font-mono text-[10.5px] text-zinc-400 tabular-nums">
                First edit at 02:14 · 3 files inspected pre-edit
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
