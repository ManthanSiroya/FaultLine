"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  FolderTree,
  Loader2,
  Rocket,
  Ticket,
} from "lucide-react";
import { CandidateCodeEditor } from "@/components/candidate/CandidateCodeEditor";
import { CandidateFileTree } from "@/components/candidate/CandidateFileTree";
import { CandidateHeaderBar } from "@/components/candidate/CandidateHeaderBar";
import { IncidentTicketPanel } from "@/components/candidate/IncidentTicketPanel";
import { TestRunnerPanel } from "@/components/candidate/TestRunnerPanel";
import { cn } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";

type LeftRailTab = "ticket" | "files";

export function CandidateWorkspaceView() {
  const injectedAssessment = useAssessmentStore((s) => s.injectedAssessment);
  const candidateFiles = useAssessmentStore((s) => s.candidateFiles);
  const openTabs = useAssessmentStore((s) => s.openTabs);
  const activeTabPath = useAssessmentStore((s) => s.activeTabPath);
  const latestTestResult = useAssessmentStore((s) => s.latestTestResult);
  const isRunningTests = useAssessmentStore((s) => s.isRunningTests);
  const isSubmitting = useAssessmentStore((s) => s.isSubmitting);
  const timeExpired = useAssessmentStore((s) => s.timeExpired);
  const demoMode = useAssessmentStore((s) => s.demoMode);
  const repository = useAssessmentStore((s) => s.repository);
  const isPreparingInjection = useAssessmentStore((s) => s.isPreparingInjection);
  const loadingFilePaths = useAssessmentStore((s) => s.loadingFilePaths);
  const fileLoadErrors = useAssessmentStore((s) => s.fileLoadErrors);

  const openCandidateFile = useAssessmentStore((s) => s.openCandidateFile);
  const closeCandidateTab = useAssessmentStore((s) => s.closeCandidateTab);
  const updateCandidateFile = useAssessmentStore((s) => s.updateCandidateFile);
  const resetCandidateFile = useAssessmentStore((s) => s.resetCandidateFile);
  const hydrateRepoFiles = useAssessmentStore((s) => s.hydrateRepoFiles);
  const runVisibleTests = useAssessmentStore((s) => s.runVisibleTests);
  const submitCandidateFix = useAssessmentStore((s) => s.submitCandidateFix);
  const tickTimer = useAssessmentStore((s) => s.tickTimer);
  const launchBugInjection = useAssessmentStore((s) => s.launchBugInjection);
  const setStage = useAssessmentStore((s) => s.setStage);

  const [railTab, setRailTab] = React.useState<LeftRailTab>("ticket");
  const [dismissedExpiryBanner, setDismissedExpiryBanner] = React.useState(false);

  // Tick timer every second while Candidate IDE is active
  React.useEffect(() => {
    if (!injectedAssessment) return;
    const intervalId = window.setInterval(() => {
      tickTimer();
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [injectedAssessment, tickTimer]);

  // Global keyboard shortcut: Ctrl/Cmd + Enter runs the test suite
  React.useEffect(() => {
    if (!injectedAssessment) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        void runVisibleTests();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [injectedAssessment, runVisibleTests]);

  const dirtyPaths = React.useMemo(() => {
    const dirty = new Set<string>();
    if (!injectedAssessment) return dirty;
    const baselineByPath = new Map(
      injectedAssessment.buggyFiles.map((file) => [file.path, file.content])
    );
    for (const file of candidateFiles) {
      const original = baselineByPath.get(file.path);
      if (original !== undefined && original !== file.content) {
        dirty.add(file.path);
      }
    }
    return dirty;
  }, [injectedAssessment, candidateFiles]);

  if (!injectedAssessment) {
    return (
      <div className="subtle-grid-bg flex min-h-[calc(100vh-3.5rem)] items-center justify-center p-6">
        <div className="surface-frosted w-full max-w-md rounded-xl border border-[#E2E8F0] p-6 text-center dark:border-white/[0.08] dark:bg-[#111114]">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-[#0284C7] dark:border-cyan-500/30 dark:bg-cyan-500/12 dark:text-[#22D3EE]">
            <Rocket className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
            No active assessment loaded
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#A1A1AA]">
            Launch bug injection for <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">{repository.name}</span> to initialize the Candidate IDE and incident ticket.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setStage("setup")}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Recruiter Setup</span>
            </button>
            {demoMode && (
              <button
                type="button"
                disabled={isPreparingInjection}
                onClick={() => void launchBugInjection(true)}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0284C7] px-3 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:opacity-60 dark:bg-[#06B6D4] dark:text-[#09090B]"
              >
                {isPreparingInjection && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Launch Instant Demo</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col">
      {/* Submission verification overlay */}
      {isSubmitting && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F8FAFC]/80 backdrop-blur-md dark:bg-[#09090B]/85"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-[#0284C7] dark:border-cyan-500/35 dark:bg-cyan-500/12 dark:text-[#22D3EE]">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <p className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
            Finalizing Candidate Submission
          </p>
          <p className="mt-1 font-mono text-xs text-[#475569] dark:text-[#A1A1AA]">
            Running visible &amp; hidden verification suites…
          </p>
        </div>
      )}

      {/* Candidate header bar (h-12) */}
      <CandidateHeaderBar
        modifiedCount={dirtyPaths.size}
        onRunTests={() => void runVisibleTests()}
        onSubmit={() => void submitCandidateFix()}
      />

      {/* Non-destructive Time Expired banner */}
      {timeExpired && !dismissedExpiryBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-800 dark:border-rose-500/25 dark:text-rose-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Time Expired.</strong> Your editor remains unlocked so you can finish cleanly, then submit your fix for evaluation.
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void submitCandidateFix()}
              className="cursor-pointer rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              Submit Now
            </button>
            <button
              type="button"
              onClick={() => setDismissedExpiryBanner(true)}
              className="cursor-pointer rounded px-2 py-1 text-[11px] opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main 3-zone IDE split */}
      <div className="flex h-[calc(100vh-3.5rem-3rem)] min-h-[540px] flex-col overflow-hidden lg:flex-row">
        {/* Left rail (340px) */}
        <aside className="surface-frosted flex h-[280px] w-full shrink-0 flex-col border-b border-[#E2E8F0] lg:h-full lg:w-[340px] lg:border-r lg:border-b-0 dark:border-white/[0.08] dark:bg-[#111114]">
          <div className="grid h-10 shrink-0 grid-cols-2 border-b border-[#E2E8F0] dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setRailTab("ticket")}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 border-b-2 text-xs font-medium transition-colors",
                railTab === "ticket"
                  ? "border-[#0284C7] text-[#0F172A] dark:border-[#06B6D4] dark:text-[#F4F4F5]"
                  : "border-transparent text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
              )}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>Incident Ticket</span>
            </button>

            <button
              type="button"
              onClick={() => setRailTab("files")}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 border-b-2 text-xs font-medium transition-colors",
                railTab === "files"
                  ? "border-[#0284C7] text-[#0F172A] dark:border-[#06B6D4] dark:text-[#F4F4F5]"
                  : "border-transparent text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
              )}
            >
              <FolderTree className="h-3.5 w-3.5" />
              <span>Files</span>
              {dirtyPaths.size > 0 && (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  {dirtyPaths.size}
                </span>
              )}
            </button>
          </div>

          {railTab === "ticket" ? (
            <IncidentTicketPanel />
          ) : (
            <CandidateFileTree
              files={candidateFiles}
              dirtyPaths={dirtyPaths}
              activeTabPath={activeTabPath}
              loadingFilePaths={loadingFilePaths}
              onOpenFile={openCandidateFile}
            />
          )}
        </aside>

        {/* Right area: Editor + Bottom Test/Console Drawer */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <CandidateCodeEditor
            files={candidateFiles}
            openTabs={openTabs}
            activeTabPath={activeTabPath}
            dirtyPaths={dirtyPaths}
            loadingFilePaths={loadingFilePaths}
            fileLoadErrors={fileLoadErrors}
            onSelectTab={openCandidateFile}
            onCloseTab={closeCandidateTab}
            onChangeContent={updateCandidateFile}
            onResetFile={resetCandidateFile}
            onRetryLoad={(path) => void hydrateRepoFiles([path])}
          />
          <TestRunnerPanel
            result={latestTestResult}
            isRunning={isRunningTests}
            executionMode={injectedAssessment.executionMode ?? "vitest_worker"}
          />
        </div>
      </div>
    </div>
  );
}
