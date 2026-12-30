"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Columns2, Loader2, Rows2, Sparkles } from "lucide-react";
import { useTheme } from "next-themes";
import { cn, detectLanguage } from "@/lib/utils";
import type {
  FileVerdict,
  FileVerdictStatus,
  InjectedAssessment,
  OptimalFileRef,
  RepoFile,
} from "@/types/assessment";

const MonacoDiffEditor = dynamic(
  () => import("@monaco-editor/react").then((mod) => mod.DiffEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[460px] w-full items-center justify-center bg-[#F8FAFC] dark:bg-[#1E1E1E]">
        <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
          <span className="font-mono">Initializing 3-way Monaco DiffEditor…</span>
        </div>
      </div>
    ),
  }
);

type DiffLens =
  | "buggy_candidate"
  | "candidate_actual"
  | "candidate_optimal"
  | "actual_optimal";

const LENSES: Array<{
  id: DiffLens;
  label: string;
  leftLabel: string;
  rightLabel: string;
}> = [
  {
    id: "buggy_candidate",
    label: "Buggy → Candidate",
    leftLabel: "Injected Buggy Start",
    rightLabel: "Candidate Submission",
  },
  {
    id: "candidate_actual",
    label: "Candidate vs. Actual",
    leftLabel: "Candidate Submission",
    rightLabel: "Original Repo Baseline",
  },
  {
    id: "candidate_optimal",
    label: "Candidate vs. Optimal",
    leftLabel: "Candidate Submission",
    rightLabel: "Optimal Reference",
  },
  {
    id: "actual_optimal",
    label: "Actual vs. Optimal",
    leftLabel: "Original Repo Baseline",
    rightLabel: "Optimal Reference",
  },
];

const STATUS_DOT: Record<FileVerdictStatus, { dot: string; label: string }> = {
  fixed: { dot: "bg-emerald-500", label: "Fixed" },
  partial: { dot: "bg-amber-500", label: "Partial" },
  unaddressed: { dot: "bg-rose-500", label: "Unaddressed" },
  extra_edit: { dot: "bg-purple-500", label: "Extra Edit" },
};

export interface ThreeWayDiffExplorerProps {
  injectedAssessment: InjectedAssessment;
  candidateFiles: RepoFile[];
  optimalFiles: OptimalFileRef[];
  fileVerdicts: FileVerdict[];
}

export function ThreeWayDiffExplorer({
  injectedAssessment,
  candidateFiles,
  optimalFiles,
  fileVerdicts,
}: ThreeWayDiffExplorerProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [lens, setLens] = React.useState<DiffLens>("buggy_candidate");
  const [renderSideBySide, setRenderSideBySide] = React.useState(true);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const fileList = React.useMemo(() => {
    if (fileVerdicts.length > 0) return fileVerdicts;
    return injectedAssessment.mutatedPaths.map<FileVerdict>((path) => ({
      path,
      status: "unaddressed",
      addedLines: 0,
      removedLines: 0,
      changedLines: 0,
      summary: "",
    }));
  }, [fileVerdicts, injectedAssessment.mutatedPaths]);

  const [selectedPath, setSelectedPath] = React.useState<string>(
    fileList[0]?.path ?? ""
  );

  React.useEffect(() => {
    if (fileList.length > 0 && !fileList.some((f) => f.path === selectedPath)) {
      setSelectedPath(fileList[0].path);
    }
  }, [fileList, selectedPath]);

  const originalByPath = React.useMemo(
    () => new Map(injectedAssessment.originalFiles.map((f) => [f.path, f.content])),
    [injectedAssessment.originalFiles]
  );
  const buggyByPath = React.useMemo(
    () => new Map(injectedAssessment.buggyFiles.map((f) => [f.path, f.content])),
    [injectedAssessment.buggyFiles]
  );
  const candidateByPath = React.useMemo(
    () => new Map(candidateFiles.map((f) => [f.path, f.content])),
    [candidateFiles]
  );
  const optimalByPath = React.useMemo(
    () => new Map(optimalFiles.map((f) => [f.path, f])),
    [optimalFiles]
  );

  const activeLensMeta = LENSES.find((l) => l.id === lens) ?? LENSES[0];
  const originalContent = originalByPath.get(selectedPath) ?? "";
  const buggyContent = buggyByPath.get(selectedPath) ?? "";
  const candidateContent = candidateByPath.get(selectedPath) ?? "";
  const optimalRef = optimalByPath.get(selectedPath);
  const optimalContent = optimalRef?.content ?? originalContent;

  const { leftCode, rightCode } = React.useMemo(() => {
    switch (lens) {
      case "buggy_candidate":
        return { leftCode: buggyContent, rightCode: candidateContent };
      case "candidate_actual":
        return { leftCode: candidateContent, rightCode: originalContent };
      case "candidate_optimal":
        return { leftCode: candidateContent, rightCode: optimalContent };
      case "actual_optimal":
        return { leftCode: originalContent, rightCode: optimalContent };
    }
  }, [lens, buggyContent, candidateContent, originalContent, optimalContent]);

  const showOptimalRationale =
    (lens === "candidate_optimal" || lens === "actual_optimal") &&
    Boolean(optimalRef?.rationale);

  const monacoTheme = mounted && resolvedTheme !== "dark" ? "light" : "vs-dark";

  const diffOptions = React.useMemo(
    () => ({
      readOnly: true,
      renderSideBySide,
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: "'JetBrains Mono', var(--font-mono), ui-monospace, monospace",
      fontLigatures: true,
      scrollBeyondLastLine: false,
      automaticLayout: true,
      renderOverviewRuler: false,
      scrollbar: {
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
      },
    }),
    [renderSideBySide]
  );

  const selectedLanguage = React.useMemo(
    () => (selectedPath ? detectLanguage(selectedPath) : "plaintext"),
    [selectedPath]
  );

  return (
    <section className="print-card surface-frosted overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] dark:bg-[#111114]">
      {/* Top row: Title + 4-way lens switcher + Side-by-Side/Inline toggle */}
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-4 lg:flex-row lg:items-center lg:justify-between dark:border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F4F4F5]">
            3-Way Code Comparison
          </h2>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
            Compare candidate edits against the injected baseline, original code, and optimal reference.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div
            role="tablist"
            aria-label="Diff comparison lens"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-white/[0.08] dark:bg-[#09090B]"
          >
            {LENSES.map((item) => {
              const isActive = lens === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setLens(item.id)}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-all",
                    isActive
                      ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#18181B] dark:text-[#22D3EE]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setRenderSideBySide((prev) => !prev)}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#F4F4F5] dark:hover:bg-white/[0.08]"
          >
            {renderSideBySide ? (
              <>
                <Columns2 className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#06B6D4]" />
                <span>Side-by-Side</span>
              </>
            ) : (
              <>
                <Rows2 className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#06B6D4]" />
                <span>Inline</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* File selector strip */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#09090B]/60">
        {fileList.map((file) => {
          const isSelected = file.path === selectedPath;
          const badge = STATUS_DOT[file.status];
          const shortName = file.path.split("/").pop() ?? file.path;

          return (
            <button
              key={file.path}
              type="button"
              onClick={() => setSelectedPath(file.path)}
              title={`${file.path} (${badge.label})`}
              className={cn(
                "flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-all",
                isSelected
                  ? "border-[#0284C7] bg-sky-500/[0.08] text-[#0F172A] ring-1 ring-[#0284C7]/20 dark:border-[#06B6D4] dark:bg-cyan-500/[0.1] dark:text-[#F4F4F5] dark:ring-cyan-500/20"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA] dark:hover:border-white/15 dark:hover:text-[#F4F4F5]"
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", badge.dot)} />
              <span className="font-mono text-[11.5px] font-medium">{shortName}</span>
              <span className="rounded bg-[#F1F5F9] px-1 py-0.5 font-mono text-[10px] dark:bg-[#18181B]">
                <span className="text-emerald-600 dark:text-emerald-400">
                  +{file.addedLines}
                </span>
                <span className="mx-0.5 text-[#94A3B8]">/</span>
                <span className="text-rose-600 dark:text-rose-400">
                  -{file.removedLines}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Explicit pane label bar + optional rationale strip */}
      <div className="border-b border-[#E2E8F0] bg-white px-4 py-2 dark:border-white/[0.08] dark:bg-[#18181B]/60">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-semibold text-[#475569] dark:bg-white/[0.08] dark:text-[#A1A1AA]">
              LEFT
            </span>
            <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">
              {activeLensMeta.leftLabel}
            </span>
          </div>

          <span className="hidden truncate text-[#475569] sm:inline dark:text-[#A1A1AA]">
            {selectedPath}
          </span>

          <div className="flex items-center gap-2">
            <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-semibold text-[#0284C7] dark:bg-cyan-500/15 dark:text-[#22D3EE]">
              RIGHT
            </span>
            <span className="font-medium text-[#0F172A] dark:text-[#F4F4F5]">
              {activeLensMeta.rightLabel}
            </span>
          </div>
        </div>

        {showOptimalRationale && (
          <div className="mt-2 flex items-start gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/[0.06] px-2.5 py-1.5 text-[11.5px] text-[#0F172A] dark:text-[#E4E4E7]">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>{optimalRef?.rationale}</span>
          </div>
        )}
      </div>

      {/* Interactive Monaco DiffEditor (screen) */}
      <div className="h-[460px] w-full overflow-hidden bg-white print:hidden dark:bg-[#1E1E1E]">
        {selectedPath && (
          <MonacoDiffEditor
            height="100%"
            language={selectedLanguage}
            original={leftCode}
            modified={rightCode}
            theme={monacoTheme}
            keepCurrentOriginalModel={true}
            keepCurrentModifiedModel={true}
            options={diffOptions}
          />
        )}
      </div>

      {/* Crisp summary table shown when printing ATS/PDF */}
      <div className="hidden p-4 print:block">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-300">
              <th className="py-1.5 font-semibold">File</th>
              <th className="py-1.5 font-semibold">Status</th>
              <th className="py-1.5 font-semibold">Diff</th>
              <th className="py-1.5 font-semibold">Assessment</th>
            </tr>
          </thead>
          <tbody>
            {fileList.map((file) => (
              <tr key={file.path} className="border-b border-slate-200">
                <td className="py-1.5 font-mono text-[11px]">{file.path}</td>
                <td className="py-1.5 capitalize">{file.status.replace("_", " ")}</td>
                <td className="py-1.5 font-mono text-[11px]">
                  +{file.addedLines} / -{file.removedLines}
                </td>
                <td className="py-1.5">{file.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
