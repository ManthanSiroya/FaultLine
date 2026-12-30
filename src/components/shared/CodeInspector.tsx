"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Code2,
  Loader2,
  PlusCircle,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useTheme } from "next-themes";
import { cn, formatByteSize, getShortLanguageLabel } from "@/lib/utils";
import type { RepoFile } from "@/types/assessment";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#F8FAFC] dark:bg-[#1E1E1E]">
      <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
        <span className="font-mono">Initializing code inspector…</span>
      </div>
    </div>
  ),
});

const INSPECTOR_MONACO_OPTIONS = {
  readOnly: true,
  minimap: { enabled: false },
  fontSize: 13,
  fontFamily: "'JetBrains Mono', var(--font-mono), ui-monospace, monospace",
  fontLigatures: true,
  scrollBeyondLastLine: false,
  padding: { top: 16, bottom: 16 },
  renderLineHighlight: "gutter" as const,
  smoothScrolling: true,
  automaticLayout: true,
  lineNumbersMinChars: 4,
  overviewRulerBorder: false,
  scrollbar: {
    verticalScrollbarSize: 8,
    horizontalScrollbarSize: 8,
  },
};

export interface CodeInspectorProps {
  file: RepoFile | null;
  isTargeted: boolean;
  isLoading?: boolean;
  loadError?: string | null;
  onToggleTarget: (path: string) => void;
  onRetryLoad?: (path: string) => void;
}

export function CodeInspector({
  file,
  isTargeted,
  isLoading = false,
  loadError = null,
  onToggleTarget,
  onRetryLoad,
}: CodeInspectorProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const monacoTheme = mounted && resolvedTheme !== "dark" ? "light" : "vs-dark";

  if (!file) {
    return (
      <section className="subtle-grid-bg flex h-full min-h-[360px] flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#09090B]">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] shadow-sm dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA]">
          <Code2 className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-medium text-[#0F172A] dark:text-[#F4F4F5]">
          No file selected
        </h3>
        <p className="mt-1 max-w-xs text-xs text-[#475569] dark:text-[#A1A1AA]">
          Choose a file from the repository explorer to inspect source code and manage bug injection targeting.
        </p>
      </section>
    );
  }

  const segments = file.path.split("/");
  const languageLabel = getShortLanguageLabel(file.path);
  const isUnloaded = file.loaded === false;

  return (
    <section className="flex h-full min-h-[420px] min-w-0 flex-col bg-white dark:bg-[#1E1E1E]">
      {/* Top file header bar */}
      <div className="surface-frosted flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 dark:border-white/[0.08] dark:bg-[#111114]">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <nav
            aria-label="File path breadcrumb"
            className="flex min-w-0 items-center gap-0.5 overflow-hidden text-xs"
          >
            {segments.map((segment, index) => {
              const isLast = index === segments.length - 1;
              return (
                <React.Fragment key={`${segment}-${index}`}>
                  {index > 0 && (
                    <ChevronRight className="h-3 w-3 shrink-0 text-[#475569]/50 dark:text-[#A1A1AA]/50" />
                  )}
                  <span
                    className={cn(
                      "truncate font-mono",
                      isLast
                        ? "font-medium text-[#0F172A] dark:text-[#F4F4F5]"
                        : "hidden text-[#475569] sm:inline dark:text-[#A1A1AA]"
                    )}
                    title={file.path}
                  >
                    {segment}
                  </span>
                </React.Fragment>
              );
            })}
          </nav>

          <span className="hidden shrink-0 rounded border border-[#E2E8F0] bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#475569] uppercase sm:inline-block dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
            {languageLabel}
          </span>

          <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-[#475569] md:inline-block dark:text-[#A1A1AA]">
            {isUnloaded
              ? formatByteSize(file.sizeBytes) || "lazy"
              : `${file.lineCount} ${file.lineCount === 1 ? "line" : "lines"}`}
          </span>
        </div>

        <button
          type="button"
          aria-pressed={isTargeted}
          aria-label={
            isTargeted
              ? `Exclude ${file.path} from bug injection`
              : `Target ${file.path} for bug injection`
          }
          onClick={() => onToggleTarget(file.path)}
          className={cn(
            "group flex min-w-[168px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
            isTargeted
              ? "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-700 dark:border-cyan-500/35 dark:bg-cyan-500/12 dark:text-cyan-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-sky-700 dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:border-cyan-500/40 dark:hover:bg-cyan-500/10 dark:hover:text-cyan-300"
          )}
        >
          {isTargeted ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 group-hover:hidden" />
              <span className="group-hover:hidden">Targeted for Injection</span>
              <XCircle className="hidden h-3.5 w-3.5 group-hover:block" />
              <span className="hidden group-hover:block">Exclude File</span>
            </>
          ) : (
            <>
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Target for Injection</span>
            </>
          )}
        </button>
      </div>

      {/* Body: Lazy error banner, loading skeleton, or Monaco read-only inspector */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {loadError && isUnloaded ? (
          <div className="subtle-grid-bg flex h-full flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#09090B]">
            <div className="flex max-w-md flex-col items-center rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-5">
              <AlertCircle className="h-5 w-5 text-rose-500" />
              <p className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                Could not fetch {file.path}
              </p>
              <p className="mt-1 text-[11.5px] text-rose-700/85 dark:text-rose-300/85">
                {loadError}
              </p>
              {onRetryLoad && (
                <button
                  type="button"
                  onClick={() => onRetryLoad(file.path)}
                  className="mt-3 flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-500/40 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:bg-[#18181B] dark:text-rose-300 dark:hover:bg-rose-500/15"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry Fetch</span>
                </button>
              )}
            </div>
          </div>
        ) : isLoading || isUnloaded ? (
          <div className="subtle-grid-bg flex h-full flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#111114]">
            <div className="surface-frosted flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] px-4 py-3 text-xs text-[#475569] shadow-sm dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
              <span className="font-mono">Fetching {file.path} from GitHub…</span>
            </div>
          </div>
        ) : (
          <MonacoEditor
            height="100%"
            path={file.path}
            language={file.language}
            value={file.content}
            theme={monacoTheme}
            keepCurrentModel={true}
            options={INSPECTOR_MONACO_OPTIONS}
          />
        )}
      </div>
    </section>
  );
}
