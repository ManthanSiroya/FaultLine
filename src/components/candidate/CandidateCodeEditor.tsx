"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { AlertCircle, Code2, Loader2, RefreshCw, RotateCcw, X } from "lucide-react";
import { useTheme } from "next-themes";
import { CandidateFileIcon } from "@/components/candidate/CandidateFileTree";
import { cn } from "@/lib/utils";
import type { RepoFile } from "@/types/assessment";

const EditableMonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#F8FAFC] dark:bg-[#1E1E1E]">
      <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#A1A1AA]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
        <span className="font-mono">Loading workspace editor…</span>
      </div>
    </div>
  ),
});

const EDITOR_MONACO_OPTIONS = {
  fontSize: 13,
  fontFamily: "'JetBrains Mono', var(--font-mono), ui-monospace, monospace",
  fontLigatures: true,
  minimap: { enabled: false },
  automaticLayout: true,
  tabSize: 2,
  scrollBeyondLastLine: false,
  padding: { top: 14, bottom: 14 },
  smoothScrolling: true,
  lineNumbersMinChars: 4,
  overviewRulerBorder: false,
  scrollbar: {
    verticalScrollbarSize: 8,
    horizontalScrollbarSize: 8,
  },
};

export interface CandidateCodeEditorProps {
  files: RepoFile[];
  openTabs: string[];
  activeTabPath: string | null;
  dirtyPaths: Set<string>;
  loadingFilePaths?: Record<string, boolean>;
  fileLoadErrors?: Record<string, string>;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onChangeContent: (path: string, content: string) => void;
  onResetFile: (path: string) => void;
  onRetryLoad?: (path: string) => void;
}

export function CandidateCodeEditor({
  files,
  openTabs,
  activeTabPath,
  dirtyPaths,
  loadingFilePaths = {},
  fileLoadErrors = {},
  onSelectTab,
  onCloseTab,
  onChangeContent,
  onResetFile,
  onRetryLoad,
}: CandidateCodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const monacoTheme = mounted && resolvedTheme !== "dark" ? "light" : "vs-dark";
  const activeFile = React.useMemo(
    () => files.find((f) => f.path === activeTabPath) ?? null,
    [files, activeTabPath]
  );

  const isActiveDirty = activeFile ? dirtyPaths.has(activeFile.path) : false;
  const isActiveUnloaded = activeFile ? activeFile.loaded === false : false;
  const isActiveLoading = activeFile ? Boolean(loadingFilePaths[activeFile.path]) : false;
  const activeLoadError = activeFile ? fileLoadErrors[activeFile.path] ?? null : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white dark:bg-[#1E1E1E]">
      {/* Multi-tab bar + Reset File action */}
      <div className="surface-frosted flex h-10 shrink-0 items-center justify-between border-b border-[#E2E8F0] dark:border-white/[0.08] dark:bg-[#111114]">
        <div className="flex h-full min-w-0 flex-1 items-center overflow-x-auto">
          {openTabs.map((tabPath) => {
            const fileName = tabPath.split("/").pop() ?? tabPath;
            const isActive = tabPath === activeTabPath;
            const isDirty = dirtyPaths.has(tabPath);

            return (
              <div
                key={tabPath}
                title={tabPath}
                className={cn(
                  "group relative flex h-full shrink-0 items-center gap-1.5 border-r border-[#E2E8F0] px-3 text-xs transition-colors dark:border-white/[0.08]",
                  isActive
                    ? "bg-white text-[#0F172A] dark:bg-[#18181B] dark:text-[#F4F4F5]"
                    : "bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:bg-[#111114] dark:text-[#A1A1AA] dark:hover:bg-[#18181B]/60 dark:hover:text-[#F4F4F5]"
                )}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-0.5 bg-[#0284C7] dark:bg-[#06B6D4]"
                  />
                )}

                <button
                  type="button"
                  onClick={() => onSelectTab(tabPath)}
                  className="flex cursor-pointer items-center gap-1.5"
                >
                  <CandidateFileIcon path={tabPath} />
                  <span className="font-mono text-[11.5px] whitespace-nowrap">
                    {fileName}
                  </span>
                  {isDirty && (
                    <span
                      aria-label="Modified"
                      className="h-1.5 w-1.5 rounded-full bg-amber-500"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tabPath);
                  }}
                  aria-label={`Close ${fileName}`}
                  className="ml-0.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded opacity-55 transition-colors hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center border-l border-[#E2E8F0] px-2.5 dark:border-white/[0.08]">
          <button
            type="button"
            disabled={!isActiveDirty || !activeFile || isActiveUnloaded}
            onClick={() => activeFile && onResetFile(activeFile.path)}
            title="Restore active file to injected starting state"
            className="flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F5]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset File</span>
          </button>
        </div>
      </div>

      {/* Editable Monaco canvas or lazy hydration overlay */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {activeFile ? (
          activeLoadError && isActiveUnloaded ? (
            <div className="subtle-grid-bg flex h-full flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#09090B]">
              <div className="flex max-w-md flex-col items-center rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-5">
                <AlertCircle className="h-5 w-5 text-rose-500" />
                <p className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Failed to load {activeFile.path}
                </p>
                <p className="mt-1 text-[11.5px] text-rose-700/85 dark:text-rose-300/85">
                  {activeLoadError}
                </p>
                {onRetryLoad && (
                  <button
                    type="button"
                    onClick={() => onRetryLoad(activeFile.path)}
                    className="mt-3 flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-500/40 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:bg-[#18181B] dark:text-rose-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry Fetch</span>
                  </button>
                )}
              </div>
            </div>
          ) : isActiveLoading || isActiveUnloaded ? (
            <div className="subtle-grid-bg flex h-full flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#111114]">
              <div className="surface-frosted flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] px-4 py-3 text-xs text-[#475569] shadow-sm dark:border-white/[0.08] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                <Loader2 className="h-4 w-4 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
                <span className="font-mono">Fetching {activeFile.path} from GitHub…</span>
              </div>
            </div>
          ) : (
            <EditableMonacoEditor
              height="100%"
              path={activeFile.path}
              language={activeFile.language}
              value={activeFile.content}
              theme={monacoTheme}
              keepCurrentModel={true}
              onChange={(value) => {
                if (value !== undefined) {
                  onChangeContent(activeFile.path, value);
                }
              }}
              options={EDITOR_MONACO_OPTIONS}
            />
          )
        ) : (
          <div className="subtle-grid-bg flex h-full flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#09090B]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] dark:border-white/[0.08] dark:bg-[#111114] dark:text-[#A1A1AA]">
              <Code2 className="h-5 w-5" />
            </div>
            <p className="mt-3 text-xs font-medium text-[#0F172A] dark:text-[#F4F4F5]">
              No editor tab open
            </p>
            <p className="mt-1 text-[11.5px] text-[#475569] dark:text-[#A1A1AA]">
              Select any file from the Files tab on the left to start debugging.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
