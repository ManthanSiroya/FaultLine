"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Github,
  Loader2,
  Package,
} from "lucide-react";
import { FileTree } from "@/components/shared/FileTree";
import { SAMPLE_REPOS } from "@/data/sampleRepos";
import { cn, formatLanguageDisplay } from "@/lib/utils";
import { useAssessmentStore } from "@/store/useAssessmentStore";
import type { Repository } from "@/types/assessment";

type SourceTab = "sample" | "github";

export function RepoSourcePanel() {
  const repository = useAssessmentStore((s) => s.repository);
  const githubRepository = useAssessmentStore((s) => s.githubRepository);
  const activePreviewPath = useAssessmentStore((s) => s.activePreviewPath);
  const targetFilePaths = useAssessmentStore((s) => s.bugConfig.targetFilePaths);
  const loadingFilePaths = useAssessmentStore((s) => s.loadingFilePaths);
  const loadRepository = useAssessmentStore((s) => s.loadRepository);
  const setActivePreviewPath = useAssessmentStore((s) => s.setActivePreviewPath);
  const toggleTargetFile = useAssessmentStore((s) => s.toggleTargetFile);
  const selectAllSourceFiles = useAssessmentStore((s) => s.selectAllSourceFiles);
  const clearTargetFiles = useAssessmentStore((s) => s.clearTargetFiles);

  const [tab, setTab] = React.useState<SourceTab>(
    repository.source === "github" ? "github" : "sample"
  );
  const [repoUrl, setRepoUrl] = React.useState(githubRepository?.repoUrl ?? "");
  const [branch, setBranch] = React.useState("");
  const [isFetching, setIsFetching] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const handleFetchRepo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedUrl = repoUrl.trim();
    if (!trimmedUrl) {
      setFetchError("Enter a GitHub repository URL or owner/repo.");
      return;
    }

    setIsFetching(true);
    setFetchError(null);

    try {
      const response = await fetch("/api/github-repo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl: trimmedUrl,
          branch: branch.trim() || undefined,
        }),
      });

      const payload = (await response.json()) as Repository & { error?: string };

      if (!response.ok) {
        setFetchError(payload.error ?? `Request failed with status ${response.status}.`);
        return;
      }

      loadRepository(payload);
    } catch {
      setFetchError("Network error while reaching the ingestion API. Please try again.");
    } finally {
      setIsFetching(false);
    }
  };

  return (
    <aside className="surface-frosted flex min-h-0 flex-col border-b border-[#E2E8F0] lg:border-r lg:border-b-0 dark:border-white/[0.08] dark:bg-[#111114]">
      {/* Segmented source selector tabs */}
      <div className="border-b border-[#E2E8F0] p-3 dark:border-white/[0.08]">
        <div
          role="tablist"
          aria-label="Repository source"
          className="grid grid-cols-2 gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-white/[0.08] dark:bg-[#09090B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "sample"}
            onClick={() => setTab("sample")}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
              tab === "sample"
                ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#18181B] dark:text-[#F4F4F5]"
                : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
            )}
          >
            <Package className="h-3.5 w-3.5" />
            <span>Sample Repos</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "github"}
            onClick={() => setTab("github")}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
              tab === "github"
                ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#18181B] dark:text-[#F4F4F5]"
                : "text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
            )}
          >
            <Github className="h-3.5 w-3.5" />
            <span>GitHub URL</span>
          </button>
        </div>

        {/* Sample Repos list */}
        {tab === "sample" ? (
          <div className="mt-3 space-y-2">
            {SAMPLE_REPOS.map((sample) => {
              const isSelected = repository.id === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => loadRepository(sample)}
                  className={cn(
                    "w-full cursor-pointer rounded-lg border p-2.5 text-left transition-all",
                    isSelected
                      ? "border-[#0284C7] bg-sky-500/[0.06] ring-1 ring-[#0284C7]/25 dark:border-[#06B6D4] dark:bg-cyan-500/[0.08] dark:ring-cyan-500/25"
                      : "border-[#E2E8F0] bg-white/70 hover:border-[#CBD5E1] hover:bg-white dark:border-white/[0.08] dark:bg-[#18181B]/70 dark:hover:border-white/15 dark:hover:bg-[#18181B]"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                          {sample.name}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                          {sample.domainTag}
                        </span>
                        <span className="font-mono text-[10px] text-[#475569] tabular-nums dark:text-[#A1A1AA]">
                          {sample.files.length} files
                        </span>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                        isSelected
                          ? "border-[#0284C7] bg-[#0284C7] text-white dark:border-[#06B6D4] dark:bg-[#06B6D4] dark:text-[#09090B]"
                          : "border-[#CBD5E1] dark:border-white/20"
                      )}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </span>
                  </div>

                  {sample.techTags && sample.techTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {sample.techTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] text-[#475569] dark:border-white/[0.06] dark:bg-[#09090B]/60 dark:text-[#A1A1AA]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          /* GitHub URL fetcher form */
          <form onSubmit={handleFetchRepo} className="mt-3 space-y-2.5">
            <div>
              <label
                htmlFor="github-repo-url"
                className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA]"
              >
                Repository URL or owner/repo
              </label>
              <input
                id="github-repo-url"
                type="text"
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  if (fetchError) setFetchError(null);
                }}
                placeholder="https://github.com/owner/repo"
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:ring-2 focus:ring-sky-500/20 focus:outline-none dark:border-white/[0.1] dark:bg-[#09090B] dark:text-[#F4F4F5] dark:placeholder:text-[#71717A] dark:focus:border-[#06B6D4] dark:focus:ring-cyan-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="github-branch"
                className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA]"
              >
                <GitBranch className="h-3 w-3" />
                <span>Branch</span>
                <span className="font-normal opacity-70">(optional)</span>
              </label>
              <input
                id="github-branch"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="Default branch"
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:ring-2 focus:ring-sky-500/20 focus:outline-none dark:border-white/[0.1] dark:bg-[#09090B] dark:text-[#F4F4F5] dark:placeholder:text-[#71717A] dark:focus:border-[#06B6D4] dark:focus:ring-cyan-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={isFetching}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#0284C7] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#06B6D4] dark:text-[#09090B] dark:hover:bg-[#22D3EE]"
            >
              {isFetching ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Indexing repository…</span>
                </>
              ) : (
                <>
                  <FolderGit2 className="h-3.5 w-3.5" />
                  <span>Fetch Repo</span>
                </>
              )}
            </button>

            {fetchError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] leading-relaxed text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{fetchError}</span>
              </div>
            )}

            {githubRepository && (
              <div
                className={cn(
                  "space-y-1.5 rounded-md border p-2 text-xs transition-colors",
                  repository.id === githubRepository.id
                    ? "border-[#0284C7]/50 bg-sky-500/[0.06] dark:border-cyan-500/40 dark:bg-cyan-500/[0.08]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] dark:border-white/[0.08] dark:bg-[#18181B]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => loadRepository(githubRepository)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate font-mono text-[11px] font-medium text-[#0F172A] dark:text-[#F4F4F5]">
                      {githubRepository.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {githubRepository.primaryLanguage && (
                        <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-sky-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                          {formatLanguageDisplay(githubRepository.primaryLanguage)}
                        </span>
                      )}
                      <span className="font-mono text-[10px] tabular-nums text-[#475569] dark:text-[#A1A1AA]">
                        {(githubRepository.totalRepoFiles ?? githubRepository.files.length).toLocaleString()} files
                      </span>
                      <span className="font-mono text-[10px] text-[#475569]/75 dark:text-[#A1A1AA]/75">
                        · {githubRepository.branch ?? githubRepository.defaultBranch ?? "main"}
                      </span>
                    </div>
                  </button>
                  {githubRepository.repoUrl && (
                    <a
                      href={githubRepository.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open repository on GitHub"
                      className="shrink-0 rounded p-1 text-[#475569] hover:bg-black/5 hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-[#F4F4F5]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {githubRepository.truncatedTree && (
                  <div className="flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>Showing first 1,000 indexed files</span>
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      </div>

      {/* Scrollable searchable hierarchical FileTree */}
      <FileTree
        repositoryId={repository.id}
        files={repository.files}
        targetFilePaths={targetFilePaths}
        activePreviewPath={activePreviewPath}
        loadingFilePaths={loadingFilePaths}
        onSelectFile={setActivePreviewPath}
        onToggleTarget={toggleTargetFile}
        onSelectAllSource={selectAllSourceFiles}
        onClearTargets={clearTargetFiles}
      />
    </aside>
  );
}
