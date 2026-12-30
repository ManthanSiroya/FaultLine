"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";
import type { AssessmentStage } from "@/types/assessment";

const STEPS: Array<{
  id: AssessmentStage;
  number: string;
  label: string;
  shortLabel: string;
}> = [
  { id: "setup", number: "1", label: "Recruiter Setup", shortLabel: "Setup" },
  { id: "candidate", number: "2", label: "Candidate IDE", shortLabel: "IDE" },
  { id: "report", number: "3", label: "3-Way Report", shortLabel: "Report" },
];

function FaultLineMark() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="7"
        className="fill-[#0F172A] dark:fill-[#18181B]"
      />
      <rect
        x="1.5"
        y="1.5"
        width="25"
        height="25"
        rx="6.5"
        className="stroke-sky-500/30 dark:stroke-white/10"
      />
      {/* Left tectonic plate */}
      <path
        d="M6 7.5H15L11.5 14L14.5 15L10.5 20.5H6V7.5Z"
        className="fill-sky-400/25 stroke-sky-400 dark:fill-cyan-500/20 dark:stroke-cyan-400"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Right shifted tectonic plate */}
      <path
        d="M17.5 7.5H22V20.5H13.5L17.5 14.5L14.5 13.5L17.5 7.5Z"
        className="fill-white/10 stroke-slate-200 dark:fill-zinc-100/10 dark:stroke-zinc-200"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Sharp fracture line */}
      <path
        d="M16.2 5.5L13 13.4L16 14.4L11.8 22.5"
        className="stroke-sky-300 dark:stroke-cyan-300"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TopNavBar() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  const activeStage = useAssessmentStore((s) => s.activeStage);
  const unlockedStages = useAssessmentStore((s) => s.unlockedStages);
  const demoMode = useAssessmentStore((s) => s.demoMode);
  const setDemoMode = useAssessmentStore((s) => s.setDemoMode);
  const setStage = useAssessmentStore((s) => s.setStage);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const effectiveDemoMode = mounted ? demoMode : false;
  const isDark = mounted ? resolvedTheme === "dark" : true;

  const checkUnlocked = (stage: AssessmentStage) => {
    if (stage === "setup") return true;
    return effectiveDemoMode || unlockedStages.includes(stage);
  };

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-[#E2E8F0] bg-white/82 backdrop-blur-md print:hidden dark:border-white/[0.08] dark:bg-[#09090B]/85">
      <div className="flex h-full items-center justify-between gap-3 px-4">
        {/* Left: Brand mark + wordmark */}
        <Link
          href="/"
          title={`Back to ${BRAND.name} home`}
          className="group flex min-w-0 items-center gap-2.5 rounded-lg pr-1.5 transition-opacity hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 dark:focus-visible:ring-cyan-400/40"
        >
          <FaultLineMark />
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-[#0F172A] transition-colors group-hover:text-sky-600 dark:text-[#F4F4F5] dark:group-hover:text-cyan-300">
              {BRAND.name}
            </span>
            <span className="hidden rounded border border-[#E2E8F0] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#475569] sm:inline-block dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              {BRAND.version}
            </span>
          </div>
        </Link>

        {/* Center: 3-step interactive pill stepper */}
        <nav
          aria-label="Assessment workflow steps"
          className="flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9]/80 p-1 dark:border-white/[0.08] dark:bg-[#111114]"
        >
          {STEPS.map((step) => {
            const isActive = activeStage === step.id;
            const unlocked = checkUnlocked(step.id);

            return (
              <button
                key={step.id}
                type="button"
                disabled={!unlocked}
                onClick={() => setStage(step.id)}
                title={
                  unlocked
                    ? `Go to ${step.number}. ${step.label}`
                    : `Locked — complete prior step or enable Instant Demo`
                }
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-150 md:px-3",
                  isActive
                    ? "bg-white text-[#0F172A] shadow-sm ring-1 ring-[#E2E8F0] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:shadow-none dark:ring-cyan-500/40"
                    : unlocked
                      ? "cursor-pointer text-[#475569] hover:bg-white/60 hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-[#F4F4F5]"
                      : "cursor-not-allowed text-[#475569]/50 dark:text-[#A1A1AA]/40"
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px] font-semibold",
                    isActive
                      ? "bg-[#0284C7] text-white dark:bg-[#06B6D4] dark:text-[#09090B]"
                      : unlocked
                        ? "bg-[#E2E8F0] text-[#475569] dark:bg-white/[0.08] dark:text-[#A1A1AA]"
                        : "bg-[#E2E8F0]/60 text-[#475569]/50 dark:bg-white/[0.04] dark:text-[#A1A1AA]/40"
                  )}
                >
                  {step.number}
                </span>
                <span className="hidden md:inline">{step.label}</span>
                <span className="md:hidden">{step.shortLabel}</span>
                {!unlocked && <Lock className="h-3 w-3 shrink-0 opacity-70" />}
              </button>
            );
          })}
        </nav>

        {/* Right: Demo Mode toggle + Theme toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={effectiveDemoMode}
            aria-label="Toggle Demo Mode"
            onClick={() => setDemoMode(!effectiveDemoMode)}
            title={
              effectiveDemoMode
                ? "Instant Demo enabled — all stages unlocked for quick preview"
                : "Live AI mode active — click to switch to Instant Demo"
            }
            className={cn(
              "group flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
              effectiveDemoMode
                ? "border-amber-500/35 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full transition-colors",
                effectiveDemoMode
                  ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]"
                  : "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
              )}
            />
            <span className="hidden whitespace-nowrap sm:inline">
              {effectiveDemoMode ? "Instant Demo" : "Live AI"}
            </span>
            <span
              className={cn(
                "relative hidden h-4 w-7 rounded-full transition-colors md:inline-flex md:items-center",
                effectiveDemoMode
                  ? "bg-amber-500/40"
                  : "bg-emerald-500/35"
              )}
            >
              <span
                className={cn(
                  "h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-150 dark:bg-[#F4F4F5]",
                  effectiveDemoMode ? "translate-x-3.5" : "translate-x-0.5"
                )}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F4F4F5]"
          >
            {mounted ? (
              isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )
            ) : (
              <span className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
