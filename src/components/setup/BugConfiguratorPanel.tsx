"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Clock,
  Gauge,
  GitBranch,
  Loader2,
  Scale,
  ShieldAlert,
  Sparkles,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";
import type { BugCategory, DifficultyTier, TimerConfig } from "@/types/assessment";

const BUG_CATEGORIES: Array<{
  id: BugCategory;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "state_data_flow",
    label: "State & Data Flow",
    subtitle: "Stale closures, broken sync",
    icon: GitBranch,
  },
  {
    id: "async_race",
    label: "Async & Race Conditions",
    subtitle: "Ordering, retries, concurrency",
    icon: Zap,
  },
  {
    id: "business_logic",
    label: "Business Logic & Edge Cases",
    subtitle: "Rounding, boundaries, invariants",
    icon: Scale,
  },
  {
    id: "security_validation",
    label: "Security & Validation",
    subtitle: "Auth bypass, unchecked input",
    icon: ShieldAlert,
  },
  {
    id: "performance_memory",
    label: "Performance & Memory",
    subtitle: "Hot paths, leaks, O(n²) loops",
    icon: Gauge,
  },
];

const DIFFICULTY_TIERS: Array<{
  id: DifficultyTier;
  label: string;
  description: string;
}> = [
  {
    id: "junior",
    label: "Junior",
    description: "Clear single-point defect discoverable via targeted unit assertions.",
  },
  {
    id: "mid",
    label: "Mid",
    description: "Subtle control-flow or boundary bug requiring careful trace reading.",
  },
  {
    id: "senior",
    label: "Senior",
    description: "Non-obvious state/invariant defect disguised behind realistic edge cases.",
  },
  {
    id: "staff",
    label: "Staff",
    description: "Systemic failure mode involving subtle interaction across module boundaries.",
  },
];

const BUG_COUNTS: Array<1 | 2 | 3> = [1, 2, 3];

const TIME_LIMITS: Array<{ value: TimerConfig; label: string }> = [
  { value: 15, label: "15m" },
  { value: 30, label: "30m" },
  { value: 45, label: "45m" },
  { value: null, label: "Untimed" },
];

export function BugConfiguratorPanel() {
  const [mounted, setMounted] = React.useState(false);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);

  const repository = useAssessmentStore((s) => s.repository);
  const bugConfig = useAssessmentStore((s) => s.bugConfig);
  const demoMode = useAssessmentStore((s) => s.demoMode);
  const isPreparingInjection = useAssessmentStore((s) => s.isPreparingInjection);
  const injectionPhaseText = useAssessmentStore((s) => s.injectionPhaseText);
  const injectionError = useAssessmentStore((s) => s.injectionError);
  const updateBugConfig = useAssessmentStore((s) => s.updateBugConfig);
  const launchBugInjection = useAssessmentStore((s) => s.launchBugInjection);
  const clearInjectionError = useAssessmentStore((s) => s.clearInjectionError);
  const cancelActiveAiRequest = useAssessmentStore((s) => s.cancelActiveAiRequest);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!isPreparingInjection) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isPreparingInjection]);

  const effectiveDemoMode = mounted ? demoMode : false;

  const targetedFiles = React.useMemo(() => {
    const targetSet = new Set(bugConfig.targetFilePaths);
    return repository.files.filter((file) => targetSet.has(file.path));
  }, [repository.files, bugConfig.targetFilePaths]);

  const totalTargetedLoc = React.useMemo(
    () => targetedFiles.reduce((sum, file) => sum + file.lineCount, 0),
    [targetedFiles]
  );

  const activeDifficulty =
    DIFFICULTY_TIERS.find((tier) => tier.id === bugConfig.difficulty) ?? DIFFICULTY_TIERS[2];

  const showCrossFileWarning =
    bugConfig.crossFilePropagation && bugConfig.targetFilePaths.length < 2;

  const canLaunch = bugConfig.targetFilePaths.length > 0 && !isPreparingInjection;

  return (
    <aside className="surface-frosted relative flex min-h-0 flex-col border-t border-[#E2E8F0] lg:border-t-0 lg:border-l dark:border-white/[0.08] dark:bg-[#111114]">
      {/* Staged frosted injection progress overlay */}
      {isPreparingInjection && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/85 p-6 text-center backdrop-blur-md dark:bg-[#09090B]/88"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-[#0284C7] dark:border-cyan-500/35 dark:bg-cyan-500/12 dark:text-[#22D3EE]">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <p className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
            {effectiveDemoMode ? "Preparing Instant Demo" : "Running Gemini Fault Injection"}
          </p>
          <p className="mt-1.5 max-w-[260px] font-mono text-[11.5px] leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
            {injectionPhaseText ?? "Mapping repository dependencies..."}
          </p>
          <div className="mt-5 flex items-center gap-1.5">
            {[
              "Mapping repository dependencies...",
              "Injecting multi-file semantic faults...",
              "Synthesizing verification suite & incident ticket...",
            ].map((step, idx) => {
              const currentIdx = [
                "Mapping repository dependencies...",
                "Injecting multi-file semantic faults...",
                "Synthesizing verification suite & incident ticket...",
              ].indexOf(injectionPhaseText ?? "Mapping repository dependencies...");
              const active = idx <= currentIdx;
              return (
                <span
                  key={step}
                  className={cn(
                    "h-1.5 w-8 rounded-full transition-colors duration-300",
                    active
                      ? "bg-[#0284C7] dark:bg-[#06B6D4]"
                      : "bg-[#E2E8F0] dark:bg-white/[0.12]"
                  )}
                />
              );
            })}
          </div>

          <p className="mt-3 font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-400">
            Elapsed: {String(elapsedSeconds).padStart(2, "0")}s
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={cancelActiveAiRequest}
              className="h-8 cursor-pointer rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.14] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
            >
              Cancel
            </button>

            {!effectiveDemoMode && elapsedSeconds >= 10 && (
              <button
                type="button"
                onClick={() => void launchBugInjection(true)}
                className="h-8 cursor-pointer rounded-md border border-amber-500/40 bg-amber-500/15 px-3 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-500/25 dark:border-amber-500/35 dark:text-amber-200"
              >
                Switch to Instant Demo
              </button>
            )}
          </div>
        </div>
      )}

      {/* Scrollable config controls */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F4F4F5]">
              Bug Injection Configurator
            </h2>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
              Define fault characteristics and scope before launching.
            </p>
          </div>
          <span className="shrink-0 rounded-md border border-[#E2E8F0] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#475569] dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
            Step 1/3
          </span>
        </div>

        {/* Bug Category Grid */}
        <section>
          <label className="mb-2 block text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            Bug Category
          </label>
          <div className="grid grid-cols-2 gap-2">
            {BUG_CATEGORIES.map((category, index) => {
              const Icon = category.icon;
              const isSelected = bugConfig.category === category.id;
              const isWide = index === BUG_CATEGORIES.length - 1;

              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => updateBugConfig({ category: category.id })}
                  className={cn(
                    "group flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-left transition-all",
                    isWide && "col-span-2",
                    isSelected
                      ? "border-[#0284C7] bg-sky-500/[0.08] ring-1 ring-[#0284C7]/20 dark:border-[#06B6D4] dark:bg-cyan-500/[0.1] dark:ring-cyan-500/20"
                      : "border-[#E2E8F0] bg-white/75 hover:border-[#CBD5E1] hover:bg-white dark:border-white/[0.08] dark:bg-[#18181B]/70 dark:hover:border-white/15 dark:hover:bg-[#18181B]"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors",
                      isSelected
                        ? "bg-[#0284C7] text-white dark:bg-[#06B6D4] dark:text-[#09090B]"
                        : "bg-[#F1F5F9] text-[#475569] group-hover:text-[#0F172A] dark:bg-white/[0.06] dark:text-[#A1A1AA] dark:group-hover:text-[#F4F4F5]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs leading-tight font-medium text-[#0F172A] dark:text-[#F4F4F5]">
                      {category.label}
                    </div>
                    <div className="mt-0.5 text-[10.5px] leading-snug text-[#475569] dark:text-[#A1A1AA]">
                      {category.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Difficulty Tier */}
        <section>
          <label className="mb-2 block text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            Difficulty Tier
          </label>
          <div
            role="radiogroup"
            aria-label="Difficulty tier"
            className="grid grid-cols-4 gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-white/[0.08] dark:bg-[#09090B]"
          >
            {DIFFICULTY_TIERS.map((tier) => {
              const isSelected = bugConfig.difficulty === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => updateBugConfig({ difficulty: tier.id })}
                  className={cn(
                    "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all",
                    isSelected
                      ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#18181B] dark:text-[#22D3EE]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
                  )}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
            {activeDifficulty.description}
          </p>
        </section>

        {/* Bug Count */}
        <section>
          <label className="mb-2 block text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            Bug Count
          </label>
          <div
            role="radiogroup"
            aria-label="Bug count"
            className="grid grid-cols-3 gap-1.5"
          >
            {BUG_COUNTS.map((count) => {
              const isSelected = bugConfig.bugCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => updateBugConfig({ bugCount: count })}
                  className={cn(
                    "cursor-pointer rounded-md border py-1.5 font-mono text-xs font-medium transition-all",
                    isSelected
                      ? "border-[#0284C7] bg-sky-500/10 text-sky-700 dark:border-[#06B6D4] dark:bg-cyan-500/12 dark:text-cyan-300"
                      : "border-[#E2E8F0] bg-white/75 text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-white/[0.08] dark:bg-[#18181B]/70 dark:text-[#A1A1AA] dark:hover:border-white/15 dark:hover:text-[#F4F4F5]"
                  )}
                >
                  {count} {count === 1 ? "Bug" : "Bugs"}
                </button>
              );
            })}
          </div>
        </section>

        {/* Assessment Time Limit */}
        <section>
          <label className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            <Clock className="h-3.5 w-3.5" />
            <span>Assessment Time Limit</span>
          </label>
          <div
            role="radiogroup"
            aria-label="Assessment time limit"
            className="grid grid-cols-4 gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-white/[0.08] dark:bg-[#09090B]"
          >
            {TIME_LIMITS.map((option) => {
              const isSelected = bugConfig.timeLimitMinutes === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => updateBugConfig({ timeLimitMinutes: option.value })}
                  className={cn(
                    "cursor-pointer rounded-md py-1.5 font-mono text-xs font-medium transition-all",
                    isSelected
                      ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#18181B] dark:text-[#22D3EE]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Cross-File Propagation Switch */}
        <section className="rounded-lg border border-[#E2E8F0] bg-white/70 p-3 dark:border-white/[0.08] dark:bg-[#18181B]/60">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#0F172A] dark:text-[#F4F4F5]">
                Cross-File Propagation
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-[#475569] dark:text-[#A1A1AA]">
                Enforce faults spanning 2+ interdependent source files.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={bugConfig.crossFilePropagation}
              aria-label="Toggle cross-file propagation"
              onClick={() =>
                updateBugConfig({
                  crossFilePropagation: !bugConfig.crossFilePropagation,
                })
              }
              className={cn(
                "relative mt-0.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors",
                bugConfig.crossFilePropagation
                  ? "bg-[#0284C7] dark:bg-[#06B6D4]"
                  : "bg-[#CBD5E1] dark:bg-white/15"
              )}
            >
              <span
                className={cn(
                  "h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150",
                  bugConfig.crossFilePropagation ? "translate-x-[18px]" : "translate-x-[3px]"
                )}
              />
            </button>
          </div>

          {showCrossFileWarning && (
            <div
              role="status"
              className="mt-2.5 flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1.5 text-[11px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Select at least 2 target files for cross-file faults.</span>
            </div>
          )}
        </section>

        {/* Recruiter Focus Prompt */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="focus-prompt"
              className="text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]"
            >
              Recruiter Focus Prompt
            </label>
            <span className="text-[10px] text-[#475569]/75 dark:text-[#A1A1AA]/70">
              Optional
            </span>
          </div>
          <textarea
            id="focus-prompt"
            rows={3}
            value={bugConfig.customInstructions}
            onChange={(e) => updateBugConfig({ customInstructions: e.target.value })}
            placeholder="e.g., Target discount stacking edge cases or async checkout race conditions..."
            className="w-full resize-none rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:ring-2 focus:ring-sky-500/20 focus:outline-none dark:border-white/[0.1] dark:bg-[#09090B] dark:text-[#F4F4F5] dark:placeholder:text-[#71717A] dark:focus:border-[#06B6D4] dark:focus:ring-cyan-500/20"
          />
        </section>

        {/* Injection Readiness Summary */}
        <section className="rounded-lg border border-[#E2E8F0] bg-white/80 p-3 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#09090B]/70">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            <Sparkles className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#06B6D4]" />
            <span>Injection Readiness</span>
          </div>

          <dl className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#475569] dark:text-[#A1A1AA]">Active Repo</dt>
              <dd className="max-w-[180px] truncate font-medium text-[#0F172A] dark:text-[#F4F4F5]">
                {repository.name}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#475569] dark:text-[#A1A1AA]">Targeted Files</dt>
              <dd className="font-mono font-medium tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
                {bugConfig.targetFilePaths.length}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#475569] dark:text-[#A1A1AA]">Total Targeted LOC</dt>
              <dd className="font-mono font-medium tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
                {totalTargetedLoc.toLocaleString()}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#475569] dark:text-[#A1A1AA]">Time Limit</dt>
              <dd className="font-mono font-medium tabular-nums text-[#0F172A] dark:text-[#F4F4F5]">
                {bugConfig.timeLimitMinutes !== null
                  ? `${bugConfig.timeLimitMinutes}m`
                  : "Untimed"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-1.5 dark:border-white/[0.06]">
              <dt className="text-[#475569] dark:text-[#A1A1AA]">Mode</dt>
              <dd className="flex items-center gap-1.5 font-medium">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    effectiveDemoMode ? "bg-amber-500" : "bg-emerald-500"
                  )}
                />
                <span
                  className={cn(
                    effectiveDemoMode
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-300"
                  )}
                >
                  {effectiveDemoMode ? "Instant Demo" : "Live AI"}
                </span>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Sticky primary CTA footer */}
      <div className="surface-frosted sticky bottom-0 space-y-2 border-t border-[#E2E8F0] p-3 dark:border-white/[0.08] dark:bg-[#111114]/95">
        {injectionError && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px] leading-relaxed text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="flex-1">{injectionError}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void launchBugInjection(true)}
                className="flex-1 cursor-pointer rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-500/25 dark:border-amber-500/35 dark:text-amber-200"
              >
                Switch to Instant Demo
              </button>
              <button
                type="button"
                onClick={clearInjectionError}
                className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium opacity-75 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={!canLaunch}
          onClick={() => void launchBugInjection()}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-all hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
        >
          {isPreparingInjection ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Preparing Assessment…</span>
            </>
          ) : (
            <>
              <span>Inject Bugs &amp; Launch Assessment</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        {bugConfig.targetFilePaths.length === 0 && (
          <p className="text-center text-[11px] text-rose-600 dark:text-rose-400">
            Select at least 1 target file in the explorer to continue.
          </p>
        )}
      </div>
    </aside>
  );
}
