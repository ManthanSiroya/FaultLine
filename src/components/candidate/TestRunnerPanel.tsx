"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Sparkles,
  Terminal,
  Trash2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ExecutionMode, RunnerLogEntry, TestRunResult } from "@/types/assessment";

type DrawerTab = "tests" | "console";

export interface TestRunnerPanelProps {
  result: TestRunResult | null;
  isRunning: boolean;
  executionMode?: ExecutionMode;
}

export function TestRunnerPanel({
  result,
  isRunning,
  executionMode = "vitest_worker",
}: TestRunnerPanelProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<DrawerTab>("tests");
  const [clearedRunId, setClearedRunId] = React.useState<string | null>(null);
  const lastSeenRunIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (result && result.runId !== lastSeenRunIdRef.current) {
      lastSeenRunIdRef.current = result.runId;
      setIsOpen(true);
      setActiveTab("tests");
    }
  }, [result]);

  const logs: RunnerLogEntry[] = React.useMemo(() => {
    if (!result || clearedRunId === result.runId) return [];
    return result.logs;
  }, [result, clearedRunId]);

  const activeEngine: ExecutionMode = result?.engine ?? executionMode;
  const isAiVerifier = activeEngine === "ai_verifier";

  return (
    <section
      className={cn(
        "flex shrink-0 flex-col border-t border-[#E2E8F0] bg-white transition-[height] duration-150 dark:border-white/[0.08] dark:bg-[#111114]",
        isOpen ? "h-56" : "h-10"
      )}
    >
      {/* Collapsible header bar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab("tests");
              if (!isOpen) setIsOpen(true);
            }}
            className={cn(
              "flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              activeTab === "tests" && isOpen
                ? "bg-[#F1F5F9] text-[#0F172A] dark:bg-[#18181B] dark:text-[#F4F4F5]"
                : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Test Results</span>
            {result && !result.compileError && (
              <span className="flex items-center gap-1 font-mono text-[10.5px]">
                <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                  {result.passed}
                </span>
                {result.failed > 0 && (
                  <span className="rounded bg-rose-500/12 px-1.5 py-0.5 text-rose-700 dark:text-rose-300">
                    {result.failed}
                  </span>
                )}
              </span>
            )}
            {result?.compileError && (
              <span className="rounded bg-rose-500/12 px-1.5 py-0.5 font-mono text-[10px] text-rose-700 dark:text-rose-300">
                ERR
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("console");
              if (!isOpen) setIsOpen(true);
            }}
            className={cn(
              "flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              activeTab === "console" && isOpen
                ? "bg-[#F1F5F9] text-[#0F172A] dark:bg-[#18181B] dark:text-[#F4F4F5]"
                : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
            )}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Console</span>
            <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] text-[#475569] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              {logs.length}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={cn(
              "hidden items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium sm:inline-flex",
              isAiVerifier
                ? "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:border-violet-400/30 dark:text-violet-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-cyan-500/30 dark:text-cyan-300"
            )}
          >
            {isAiVerifier ? (
              <Sparkles className="h-3 w-3" />
            ) : (
              <Cpu className="h-3 w-3" />
            )}
            <span>
              {isAiVerifier ? "AI Polyglot Verifier" : "Offline Vitest Worker"}
            </span>
          </span>

          {activeTab === "console" && isOpen && logs.length > 0 && result && (
            <button
              type="button"
              onClick={() => setClearedRunId(result.runId)}
              className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F5]"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? "Collapse test drawer" : "Expand test drawer"}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F5]"
          >
            {isOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Drawer body */}
      {isOpen && (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#E2E8F0] bg-[#F8FAFC] dark:border-white/[0.08] dark:bg-[#09090B]">
          {activeTab === "tests" ? (
            isRunning ? (
              <div className="flex h-full items-center justify-center gap-2 font-mono text-xs text-[#475569] dark:text-[#A1A1AA]">
                <span>
                  {isAiVerifier
                    ? "Running AI Polyglot static/symbolic verification…"
                    : "Executing TypeScript test suite in Web Worker…"}
                </span>
              </div>
            ) : !result ? (
              <div className="flex h-full items-center justify-center px-4 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                Click{" "}
                <span className="mx-1 font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                  Run Tests
                </span>{" "}
                or press{" "}
                <kbd className="mx-1 rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-white/[0.1] dark:bg-[#18181B]">
                  Ctrl/Cmd + Enter
                </kbd>{" "}
                to execute verification using{" "}
                {isAiVerifier ? "AI Polyglot Verifier" : "Offline Vitest Worker"}.
              </div>
            ) : result.compileError ? (
              <div className="space-y-2 p-3">
                {result.verifierNote && (
                  <div className="rounded-md border border-violet-500/25 bg-violet-500/[0.08] px-2.5 py-1.5 font-mono text-[11px] text-violet-700 dark:text-violet-300">
                    {result.verifierNote}
                  </div>
                )}
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Execution Error</span>
                  </div>
                  <pre className="overflow-x-auto font-mono text-[11.5px] whitespace-pre-wrap">
                    {result.compileError}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="space-y-3 p-3">
                {result.verifierNote && (
                  <div className="flex items-center gap-1.5 rounded-md border border-violet-500/25 bg-violet-500/[0.08] px-2.5 py-1.5 font-mono text-[11px] text-violet-700 dark:text-violet-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>{result.verifierNote}</span>
                  </div>
                )}

                {/* Summary strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs dark:border-white/[0.08] dark:bg-[#111114]">
                  <div className="flex items-center gap-3 font-mono text-[11.5px]">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {result.passed} Passed
                    </span>
                    <span
                      className={cn(
                        "font-semibold",
                        result.failed > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-[#475569] dark:text-[#A1A1AA]"
                      )}
                    >
                      {result.failed} Failed
                    </span>
                    <span className="text-[#475569] dark:text-[#A1A1AA]">
                      {result.total} Total
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#475569] dark:text-[#A1A1AA]">
                    {result.durationMs}ms
                  </span>
                </div>

                {/* Suites */}
                {result.suites.map((suite) => (
                  <div
                    key={`${suite.filePath}-${suite.name}`}
                    className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white dark:border-white/[0.08] dark:bg-[#111114]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9]/70 px-3 py-1.5 dark:border-white/[0.06] dark:bg-[#18181B]/70">
                      <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                        {suite.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#475569] dark:text-[#A1A1AA]">
                        {suite.passed}/{suite.tests.length} · {suite.durationMs}ms
                      </span>
                    </div>

                    <ul className="divide-y divide-[#E2E8F0] dark:divide-white/[0.05]">
                      {suite.tests.map((testCase) => (
                        <li key={testCase.name} className="px-3 py-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-2">
                              {testCase.status === "passed" ? (
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              ) : (
                                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                              )}
                              <span className="text-[#0F172A] dark:text-[#F4F4F5]">
                                {testCase.name}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#475569] dark:text-[#A1A1AA]">
                              {testCase.durationMs}ms
                            </span>
                          </div>

                          {testCase.error && (
                            <pre className="mt-2 overflow-x-auto rounded border border-rose-500/25 bg-rose-500/[0.07] p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-rose-700 dark:border-rose-500/25 dark:text-rose-300">
                              {testCase.error}
                            </pre>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )
          ) : logs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#475569] dark:text-[#A1A1AA]">
              No console output captured from the latest test run.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] font-mono text-[11.5px] dark:divide-white/[0.05]">
              {logs.map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${idx}`}
                  className={cn(
                    "flex items-start gap-2.5 px-3 py-1.5",
                    entry.level === "error" &&
                      "bg-rose-500/[0.06] text-rose-700 dark:text-rose-300",
                    entry.level === "warn" &&
                      "bg-amber-500/[0.06] text-amber-700 dark:text-amber-300",
                    entry.level === "log" && "text-[#0F172A] dark:text-[#E4E4E7]"
                  )}
                >
                  <span className="shrink-0 text-[10px] uppercase opacity-60">
                    {entry.level}
                  </span>
                  <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
                    {entry.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
