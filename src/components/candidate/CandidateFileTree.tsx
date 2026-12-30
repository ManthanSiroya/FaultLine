"use client";

import * as React from "react";
import {
  Braces,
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
import { cn, formatByteSize, isTestFilePath } from "@/lib/utils";
import type { RepoFile } from "@/types/assessment";

interface FolderNode {
  kind: "folder";
  name: string;
  path: string;
  children: ExplorerNode[];
  filePaths: string[];
}

interface FileNode {
  kind: "file";
  name: string;
  path: string;
  file: RepoFile;
}

type ExplorerNode = FolderNode | FileNode;

function buildTree(files: RepoFile[]): { nodes: ExplorerNode[]; allFolders: string[] } {
  interface MutableFolder {
    name: string;
    path: string;
    folders: Map<string, MutableFolder>;
    files: FileNode[];
  }

  const root: MutableFolder = { name: "", path: "", folders: new Map(), files: [] };
  const allFolders: string[] = [];

  for (const file of files) {
    const parts = file.path.split("/");
    const name = parts[parts.length - 1] ?? file.path;
    let cur = root;

    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      const folderPath = cur.path ? `${cur.path}/${seg}` : seg;
      let existing = cur.folders.get(seg);
      if (!existing) {
        existing = { name: seg, path: folderPath, folders: new Map(), files: [] };
        cur.folders.set(seg, existing);
        allFolders.push(folderPath);
      }
      cur = existing;
    }

    cur.files.push({ kind: "file", name, path: file.path, file });
  }

  function finalize(folder: MutableFolder): ExplorerNode[] {
    const dirs = [...folder.folders.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map<FolderNode>((sub) => {
        const children = finalize(sub);
        const filePaths: string[] = [];
        for (const child of children) {
          if (child.kind === "file") filePaths.push(child.path);
          else filePaths.push(...child.filePaths);
        }
        return { kind: "folder", name: sub.name, path: sub.path, children, filePaths };
      });
    const list = [...folder.files].sort((a, b) => a.name.localeCompare(b.name));
    return [...dirs, ...list];
  }

  return { nodes: finalize(root), allFolders };
}

function getAncestorFolders(filePath: string | null): string[] {
  if (!filePath) return [];
  const parts = filePath.split("/");
  const list: string[] = [];
  let cur = "";
  for (let i = 0; i < parts.length - 1; i++) {
    cur = cur ? `${cur}/${parts[i]}` : parts[i];
    list.push(cur);
  }
  return list;
}

export const CandidateFileIcon = React.memo(function CandidateFileIcon({
  path,
}: {
  path: string;
}) {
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

interface CandidateFileRowProps {
  node: FileNode;
  depth: number;
  isActive: boolean;
  isDirty: boolean;
  isLoading: boolean;
  onOpenFile: (path: string) => void;
}

const CandidateFileRow = React.memo(function CandidateFileRow({
  node,
  depth,
  isActive,
  isDirty,
  isLoading,
  onOpenFile,
}: CandidateFileRowProps) {
  const paddingLeft = 10 + depth * 14;
  const isTest = isTestFilePath(node.path);
  const isLazy = node.file.loaded === false;
  const sizeLabel = formatByteSize(node.file.sizeBytes);

  return (
    <button
      type="button"
      onClick={() => onOpenFile(node.path)}
      style={{ paddingLeft }}
      title={node.path}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2.5 text-left text-xs transition-colors",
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

      <CandidateFileIcon path={node.path} />

      <span
        className={cn(
          "min-w-0 flex-1 truncate font-mono text-[11.5px]",
          isActive && "font-medium",
          isLazy && "opacity-75"
        )}
      >
        {node.name}
      </span>

      {isLoading ? (
        <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#0284C7] dark:text-[#06B6D4]" />
      ) : (
        <>
          {isTest && (
            <span className="shrink-0 rounded bg-emerald-500/12 px-1 py-0.5 font-mono text-[9px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              TEST
            </span>
          )}

          {isLazy && !isTest && (
            <span className="flex shrink-0 items-center gap-1 font-mono text-[9.5px] tabular-nums text-[#475569]/65 dark:text-[#A1A1AA]/55">
              <span className="h-1 w-1 rounded-full bg-[#94A3B8] dark:bg-white/25" />
              {sizeLabel || "lazy"}
            </span>
          )}

          {isDirty && (
            <span
              title="Modified from injected baseline"
              className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
            />
          )}
        </>
      )}
    </button>
  );
});

export interface CandidateFileTreeProps {
  files: RepoFile[];
  dirtyPaths: Set<string>;
  activeTabPath: string | null;
  loadingFilePaths?: Record<string, boolean>;
  onOpenFile: (path: string) => void;
}

export function CandidateFileTree({
  files,
  dirtyPaths,
  activeTabPath,
  loadingFilePaths = {},
  onOpenFile,
}: CandidateFileTreeProps) {
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredFiles = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return files;
    return files.filter((file) => file.path.toLowerCase().includes(query));
  }, [files, searchQuery]);

  const { nodes, allFolders } = React.useMemo(
    () => buildTree(filteredFiles),
    [filteredFiles]
  );

  const isSearching = searchQuery.trim().length > 0;
  const [expanded, setExpanded] = React.useState<Set<string>>(() => {
    if (files.length <= 30) return new Set(allFolders);
    return new Set(getAncestorFolders(activeTabPath));
  });

  React.useEffect(() => {
    if (isSearching) {
      setExpanded(new Set(allFolders));
    }
  }, [isSearching, allFolders]);

  React.useEffect(() => {
    if (!activeTabPath) return;
    const ancestors = getAncestorFolders(activeTabPath);
    if (ancestors.length === 0) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const a of ancestors) {
        if (!next.has(a)) {
          next.add(a);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeTabPath]);

  const toggleFolder = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const renderNodes = (items: ExplorerNode[], depth: number): React.ReactNode =>
    items.map((node) => {
      const paddingLeft = 10 + depth * 14;

      if (node.kind === "folder") {
        const isOpen = expanded.has(node.path);
        const hasDirty = node.filePaths.some((p) => dirtyPaths.has(p));

        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              style={{ paddingLeft }}
              className="flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2.5 text-left text-xs text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-[#F4F4F5]"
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
              {hasDirty && (
                <span
                  aria-label="Contains modified files"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                />
              )}
            </button>
            {isOpen && <div>{renderNodes(node.children, depth + 1)}</div>}
          </div>
        );
      }

      return (
        <CandidateFileRow
          key={node.path}
          node={node}
          depth={depth}
          isActive={activeTabPath === node.path}
          isDirty={dirtyPaths.has(node.path)}
          isLoading={Boolean(loadingFilePaths[node.path])}
          onOpenFile={onOpenFile}
        />
      );
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-[#E2E8F0] px-2.5 py-2 dark:border-white/[0.08]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8] dark:text-[#71717A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter files by name or path..."
            aria-label="Filter workspace files"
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
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {filteredFiles.length === 0 ? (
          <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
            No files match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="space-y-0.5">{renderNodes(nodes, 0)}</div>
        )}
      </div>
    </div>
  );
}
