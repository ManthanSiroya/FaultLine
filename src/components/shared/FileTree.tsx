"use client";

import * as React from "react";
import {
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  Hash,
  Loader2,
  Search,
  X,
} from "lucide-react";
import {
  cn,
  formatByteSize,
  isCodeSourceFile,
  isTestFilePath,
} from "@/lib/utils";
import type { RepoFile } from "@/types/assessment";

interface TreeFolderNode {
  kind: "folder";
  name: string;
  path: string;
  children: TreeNode[];
  filePaths: string[];
}

interface TreeFileNode {
  kind: "file";
  name: string;
  path: string;
  file: RepoFile;
}

type TreeNode = TreeFolderNode | TreeFileNode;

function buildFileTree(files: RepoFile[]): {
  nodes: TreeNode[];
  allFolderPaths: string[];
} {
  interface MutableFolder {
    name: string;
    path: string;
    folders: Map<string, MutableFolder>;
    files: TreeFileNode[];
  }

  const root: MutableFolder = {
    name: "",
    path: "",
    folders: new Map(),
    files: [],
  };

  const allFolderPaths: string[] = [];

  for (const file of files) {
    const parts = file.path.split("/");
    const fileName = parts[parts.length - 1] ?? file.path;
    let current = root;

    for (let i = 0; i < parts.length - 1; i++) {
      const segment = parts[i];
      const folderPath = current.path ? `${current.path}/${segment}` : segment;
      let existing = current.folders.get(segment);
      if (!existing) {
        existing = {
          name: segment,
          path: folderPath,
          folders: new Map(),
          files: [],
        };
        current.folders.set(segment, existing);
        allFolderPaths.push(folderPath);
      }
      current = existing;
    }

    current.files.push({
      kind: "file",
      name: fileName,
      path: file.path,
      file,
    });
  }

  function finalize(folder: MutableFolder): TreeNode[] {
    const sortedFolders = [...folder.folders.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map<TreeFolderNode>((sub) => {
        const children = finalize(sub);
        const filePaths: string[] = [];
        for (const child of children) {
          if (child.kind === "file") {
            filePaths.push(child.path);
          } else {
            filePaths.push(...child.filePaths);
          }
        }
        return {
          kind: "folder",
          name: sub.name,
          path: sub.path,
          children,
          filePaths,
        };
      });

    const sortedFiles = [...folder.files].sort((a, b) => a.name.localeCompare(b.name));
    return [...sortedFolders, ...sortedFiles];
  }

  return { nodes: finalize(root), allFolderPaths };
}

function getAncestorFolders(paths: string[]): string[] {
  const ancestors = new Set<string>();
  for (const p of paths) {
    const parts = p.split("/");
    let cur = "";
    for (let i = 0; i < parts.length - 1; i++) {
      cur = cur ? `${cur}/${parts[i]}` : parts[i];
      ancestors.add(cur);
    }
  }
  return Array.from(ancestors);
}

const FileIcon = React.memo(function FileIcon({ path }: { path: string }) {
  const lower = path.toLowerCase();

  if (isTestFilePath(lower)) {
    return <FlaskConical className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" />;
  }
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-cyan-400" />;
  }
  if (lower.endsWith(".js") || lower.endsWith(".jsx") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />;
  }
  if (lower.endsWith(".c") || lower.endsWith(".h") || lower.endsWith(".cpp") || lower.endsWith(".hpp") || lower.endsWith(".cc")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />;
  }
  if (lower.endsWith(".py")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />;
  }
  if (lower.endsWith(".go")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />;
  }
  if (lower.endsWith(".rs")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />;
  }
  if (lower.endsWith(".java") || lower.endsWith(".kt") || lower.endsWith(".scala")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />;
  }
  if (lower.endsWith(".json")) {
    return <Braces className="h-3.5 w-3.5 shrink-0 text-yellow-600 dark:text-yellow-400" />;
  }
  if (lower.endsWith(".css") || lower.endsWith(".scss")) {
    return <Hash className="h-3.5 w-3.5 shrink-0 text-violet-500 dark:text-violet-400" />;
  }
  return <FileText className="h-3.5 w-3.5 shrink-0 text-[#475569] dark:text-[#A1A1AA]" />;
});

interface FileRowProps {
  node: TreeFileNode;
  depth: number;
  isActive: boolean;
  isTargeted: boolean;
  isLoading: boolean;
  onSelectFile: (path: string) => void;
  onToggleTarget: (path: string) => void;
}

const FileRow = React.memo(function FileRow({
  node,
  depth,
  isActive,
  isTargeted,
  isLoading,
  onSelectFile,
  onToggleTarget,
}: FileRowProps) {
  const paddingLeft = 10 + depth * 14;
  const isLazy = node.file.loaded === false;
  const sizeLabel = formatByteSize(node.file.sizeBytes);

  return (
    <div
      style={{ paddingLeft }}
      onClick={() => onSelectFile(node.path)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectFile(node.path);
        }
      }}
      title={node.path}
      className={cn(
        "group relative flex cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2.5 text-xs transition-colors",
        isActive
          ? "bg-sky-500/10 text-[#0F172A] dark:bg-cyan-500/12 dark:text-[#F4F4F5]"
          : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-[#F4F4F5]"
      )}
    >
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[#0284C7] dark:bg-[#06B6D4]"
        />
      )}

      <button
        type="button"
        role="checkbox"
        aria-checked={isTargeted}
        aria-label={`Target ${node.path} for bug injection`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleTarget(node.path);
        }}
        className={cn(
          "flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-[3px] border transition-colors",
          isTargeted
            ? "border-[#0284C7] bg-[#0284C7] text-white dark:border-[#06B6D4] dark:bg-[#06B6D4] dark:text-[#09090B]"
            : "border-[#CBD5E1] bg-white hover:border-[#0284C7]/60 dark:border-white/20 dark:bg-transparent dark:hover:border-cyan-400/60"
        )}
      >
        {isTargeted && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      </button>

      <FileIcon path={node.path} />

      <span
        className={cn(
          "min-w-0 flex-1 truncate font-mono text-[11.5px]",
          isActive && "font-medium",
          isLazy && "opacity-80"
        )}
      >
        {node.name}
      </span>

      {isLoading ? (
        <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
      ) : isLazy ? (
        <span
          title="On-demand lazy file — click to fetch contents from GitHub"
          className="flex shrink-0 items-center gap-1 font-mono text-[9.5px] tabular-nums text-[#475569]/65 dark:text-[#A1A1AA]/55"
        >
          <span className="h-1 w-1 rounded-full bg-[#94A3B8] dark:bg-white/25" />
          {sizeLabel || "lazy"}
        </span>
      ) : (
        <span
          className={cn(
            "shrink-0 font-mono text-[10px] tabular-nums",
            isActive
              ? "text-[#0F172A]/70 dark:text-[#F4F4F5]/65"
              : "text-[#475569]/65 dark:text-[#A1A1AA]/55"
          )}
        >
          {node.file.lineCount}
        </span>
      )}
    </div>
  );
});

export interface FileTreeProps {
  repositoryId: string;
  files: RepoFile[];
  targetFilePaths: string[];
  activePreviewPath: string | null;
  loadingFilePaths?: Record<string, boolean>;
  onSelectFile: (path: string) => void;
  onToggleTarget: (path: string) => void;
  onSelectAllSource: (allowedPaths?: string[]) => void;
  onClearTargets: () => void;
}

export function FileTree({
  repositoryId,
  files,
  targetFilePaths,
  activePreviewPath,
  loadingFilePaths = {},
  onSelectFile,
  onToggleTarget,
  onSelectAllSource,
  onClearTargets,
}: FileTreeProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [codeOnly, setCodeOnly] = React.useState(false);

  const filteredFiles = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      if (codeOnly && !isCodeSourceFile(file.path)) return false;
      if (query && !file.path.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [files, searchQuery, codeOnly]);

  const { nodes, allFolderPaths } = React.useMemo(
    () => buildFileTree(filteredFiles),
    [filteredFiles]
  );
  const targetSet = React.useMemo(() => new Set(targetFilePaths), [targetFilePaths]);

  const matchingSourceCount = React.useMemo(
    () =>
      filteredFiles.filter((f) => isCodeSourceFile(f.path) && !isTestFilePath(f.path)).length,
    [filteredFiles]
  );

  const isLargeRepo = files.length > 30;
  const isSearching = searchQuery.trim().length > 0;

  const [expandedFolders, setExpandedFolders] = React.useState<Set<string>>(() => {
    if (!isLargeRepo) return new Set(allFolderPaths);
    const seedPaths = [...targetFilePaths, ...(activePreviewPath ? [activePreviewPath] : [])];
    return new Set(getAncestorFolders(seedPaths));
  });

  // Reset expansion strategy cleanly on repository change
  React.useEffect(() => {
    if (files.length <= 30) {
      setExpandedFolders(new Set(allFolderPaths));
    } else {
      const seedPaths = [...targetFilePaths, ...(activePreviewPath ? [activePreviewPath] : [])];
      setExpandedFolders(new Set(getAncestorFolders(seedPaths)));
    }
    setSearchQuery("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repositoryId]);

  // Auto-expand all matching folders while searching
  React.useEffect(() => {
    if (isSearching) {
      setExpandedFolders(new Set(allFolderPaths));
    }
  }, [isSearching, allFolderPaths]);

  const toggleFolder = (folderPath: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const renderNodes = (items: TreeNode[], depth: number): React.ReactNode => {
    return items.map((node) => {
      const paddingLeft = 10 + depth * 14;

      if (node.kind === "folder") {
        const isOpen = expandedFolders.has(node.path);
        const targetedInside = node.filePaths.reduce(
          (count, path) => (targetSet.has(path) ? count + 1 : count),
          0
        );

        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              style={{ paddingLeft }}
              className="group flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2.5 text-left text-xs text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-[#F4F4F5]"
            >
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
              )}
              {isOpen ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-sky-600/80 dark:text-cyan-400/80" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-[#475569]/80 dark:text-[#A1A1AA]/80" />
              )}
              <span className="min-w-0 flex-1 truncate font-medium">{node.name}</span>
              {targetedInside > 0 && (
                <span className="shrink-0 rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                  {targetedInside}/{node.filePaths.length}
                </span>
              )}
            </button>
            {isOpen && <div>{renderNodes(node.children, depth + 1)}</div>}
          </div>
        );
      }

      return (
        <FileRow
          key={node.path}
          node={node}
          depth={depth}
          isActive={activePreviewPath === node.path}
          isTargeted={targetSet.has(node.path)}
          isLoading={Boolean(loadingFilePaths[node.path])}
          onSelectFile={onSelectFile}
          onToggleTarget={onToggleTarget}
        />
      );
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header row with quick actions */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-3 py-2 dark:border-white/[0.08]">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold tracking-wider text-[#475569] uppercase dark:text-[#A1A1AA]">
            Files
          </span>
          <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] text-[#475569] tabular-nums dark:bg-[#18181B] dark:text-[#A1A1AA]">
            {targetFilePaths.length}/{files.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title={
              matchingSourceCount > 10
                ? "Selects first 10 matching source files to keep prompts focused"
                : "Select all matching source code files"
            }
            onClick={() => onSelectAllSource(filteredFiles.map((f) => f.path))}
            className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-[#0284C7] transition-colors hover:bg-sky-500/10 dark:text-[#22D3EE] dark:hover:bg-cyan-500/10"
          >
            {matchingSourceCount > 10 ? "Select Top 10" : "Select All Source"}
          </button>
          <span className="text-[#CBD5E1] dark:text-white/15">|</span>
          <button
            type="button"
            onClick={onClearTargets}
            disabled={targetFilePaths.length === 0}
            className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-[#F4F4F5]"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Compact search + Code Only filter bar */}
      <div className="flex items-center gap-1.5 border-b border-[#E2E8F0] px-2.5 py-2 dark:border-white/[0.08]">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8] dark:text-[#71717A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter files by name or path..."
            aria-label="Filter repository files"
            className="h-7 w-full rounded-md border border-[#E2E8F0] bg-white pr-6 pl-7 text-[11.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:ring-1 focus:ring-sky-500/20 focus:outline-none dark:border-white/[0.1] dark:bg-[#09090B] dark:text-[#F4F4F5] dark:placeholder:text-[#71717A] dark:focus:border-[#06B6D4]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear file filter"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F4F4F5]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <button
          type="button"
          aria-pressed={codeOnly}
          onClick={() => setCodeOnly((prev) => !prev)}
          title="Filter down to source/header code files only"
          className={cn(
            "h-7 shrink-0 cursor-pointer rounded-md border px-2 text-[10.5px] font-medium whitespace-nowrap transition-colors",
            codeOnly
              ? "border-[#0284C7] bg-sky-500/12 text-sky-700 dark:border-[#06B6D4] dark:bg-cyan-500/15 dark:text-cyan-300"
              : "border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A] dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
          )}
        >
          Code Only
        </button>
      </div>

      {/* Tree listing */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {filteredFiles.length === 0 ? (
          <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
            {files.length === 0
              ? "No files loaded in the active repository."
              : "No files match the active search or filter."}
          </div>
        ) : (
          <div className="space-y-0.5">{renderNodes(nodes, 0)}</div>
        )}
      </div>
    </div>
  );
}
