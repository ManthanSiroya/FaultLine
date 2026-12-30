import { NextResponse } from "next/server";
import {
  computePrimaryLanguage,
  countLines,
  detectLanguage,
  formatLanguageDisplay,
  isCodeSourceFile,
  isIgnoredRepoPath,
  selectDefaultTargetPaths,
} from "@/lib/utils";
import type { RepoFile, Repository } from "@/types/assessment";

const MAX_BLOB_BYTES = 250_000;
const MAX_INDEXED_FILES = 1_000;

interface GitHubRepoMeta {
  name: string;
  full_name: string;
  description: string | null;
  default_branch: string;
  language: string | null;
  topics?: string[];
}

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
  url: string;
}

interface GitHubTreeResponse {
  sha: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

function parseGitHubRepo(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let candidate = trimmed;

  if (/^https?:\/\//i.test(candidate)) {
    try {
      const url = new URL(candidate);
      const hostname = url.hostname.toLowerCase();
      if (hostname !== "github.com" && hostname !== "www.github.com") {
        return null;
      }
      candidate = url.pathname;
    } catch {
      return null;
    }
  } else if (/^(www\.)?github\.com\//i.test(candidate)) {
    candidate = candidate.replace(/^(www\.)?github\.com\//i, "");
  }

  const normalized = candidate.replace(/^\/+/, "").replace(/\/+$/, "");
  const parts = normalized.split("/");
  if (parts.length !== 2) return null;

  const owner = parts[0].trim();
  const repo = parts[1].replace(/\.git$/i, "").trim();

  const validSegment = /^[A-Za-z0-9._-]+$/;
  if (
    !owner ||
    !repo ||
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    !validSegment.test(owner) ||
    !validSegment.test(repo)
  ) {
    return null;
  }

  return { owner, repo };
}

function encodePathSegments(filePath: string): string {
  return filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function buildHeaders(accept = "application/vnd.github+json"): HeadersInit {
  const headers: Record<string, string> = {
    Accept: accept,
    "User-Agent": "FaultLine-App",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function buildRateLimitMessage(res: Response): string {
  const remaining = res.headers.get("x-ratelimit-remaining");
  const resetRaw = res.headers.get("x-ratelimit-reset");

  if (remaining === "0") {
    let resetNote = "";
    if (resetRaw) {
      const resetMs = Number(resetRaw) * 1000;
      if (Number.isFinite(resetMs)) {
        const minutes = Math.max(1, Math.ceil((resetMs - Date.now()) / 60_000));
        resetNote = ` Try again in ~${minutes} minute${minutes === 1 ? "" : "s"}`;
      }
    }
    return `GitHub API rate limit exceeded.${resetNote}${resetNote ? ", or" : " Please"} configure GITHUB_TOKEN in your environment for higher limits.`;
  }

  return "Access denied by GitHub (403). The repository may be private or restricted. Add a valid GITHUB_TOKEN if required.";
}

async function fetchRawFile(
  owner: string,
  repo: string,
  branch: string,
  filePath: string
): Promise<string | null> {
  const hasToken = Boolean(process.env.GITHUB_TOKEN?.trim());
  const url = hasToken
    ? `https://api.github.com/repos/${owner}/${repo}/contents/${encodePathSegments(filePath)}?ref=${encodeURIComponent(branch)}`
    : `https://raw.githubusercontent.com/${owner}/${repo}/${encodePathSegments(branch)}/${encodePathSegments(filePath)}`;

  const res = await fetch(url, {
    headers: buildHeaders(hasToken ? "application/vnd.github.raw+json" : "text/plain; charset=utf-8"),
    cache: "no-store",
  });

  if (!res.ok) return null;
  const content = await res.text();
  if (Buffer.byteLength(content, "utf8") > MAX_BLOB_BYTES) return null;
  if (content.includes("\u0000")) return null;
  return content;
}

export async function POST(request: Request) {
  let body: { repoUrl?: unknown; branch?: unknown };
  try {
    body = (await request.json()) as { repoUrl?: unknown; branch?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const rawRepoUrl = typeof body.repoUrl === "string" ? body.repoUrl : "";
  const requestedBranch =
    typeof body.branch === "string" && body.branch.trim().length > 0
      ? body.branch.trim()
      : undefined;

  const parsed = parseGitHubRepo(rawRepoUrl);
  if (!parsed) {
    return NextResponse.json(
      {
        error:
          "Invalid repository URL. Enter a standard GitHub URL (https://github.com/owner/repo) or owner/repo.",
      },
      { status: 400 }
    );
  }

  const { owner, repo } = parsed;
  const apiHeaders = buildHeaders();

  try {
    const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: apiHeaders,
      cache: "no-store",
    });

    if (metaRes.status === 404) {
      return NextResponse.json(
        { error: `Repository "${owner}/${repo}" was not found or is private.` },
        { status: 404 }
      );
    }

    if (metaRes.status === 403) {
      return NextResponse.json({ error: buildRateLimitMessage(metaRes) }, { status: 403 });
    }

    if (metaRes.status === 401) {
      return NextResponse.json(
        { error: "GitHub authentication failed (401). Check your GITHUB_TOKEN configuration." },
        { status: 401 }
      );
    }

    if (!metaRes.ok) {
      return NextResponse.json(
        { error: `GitHub returned HTTP ${metaRes.status} while inspecting "${owner}/${repo}".` },
        { status: metaRes.status >= 500 ? 502 : metaRes.status }
      );
    }

    const meta = (await metaRes.json()) as GitHubRepoMeta;
    const branch = requestedBranch ?? meta.default_branch;

    const treeRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      {
        headers: apiHeaders,
        cache: "no-store",
      }
    );

    if (treeRes.status === 404) {
      return NextResponse.json(
        { error: `Branch "${branch}" was not found in "${owner}/${repo}".` },
        { status: 404 }
      );
    }

    if (treeRes.status === 403) {
      return NextResponse.json({ error: buildRateLimitMessage(treeRes) }, { status: 403 });
    }

    if (!treeRes.ok) {
      return NextResponse.json(
        { error: `GitHub returned HTTP ${treeRes.status} while loading the repository file tree.` },
        { status: treeRes.status >= 500 ? 502 : treeRes.status }
      );
    }

    const treeData = (await treeRes.json()) as GitHubTreeResponse;

    const eligibleItems = (treeData.tree ?? [])
      .filter((item): item is GitHubTreeItem => item.type === "blob" && Boolean(item.path))
      .filter((item) => !isIgnoredRepoPath(item.path))
      .filter((item) => (typeof item.size === "number" ? item.size <= MAX_BLOB_BYTES : true));

    if (eligibleItems.length === 0) {
      return NextResponse.json(
        {
          error:
            "No readable text or source files (under 250 KB) were found in this repository.",
        },
        { status: 422 }
      );
    }

    // Prioritize real code source files ahead of docs/templates when capping at 1,000 indexed entries
    const prioritizedItems = [...eligibleItems].sort((a, b) => {
      const aCode = isCodeSourceFile(a.path) ? 1 : 0;
      const bCode = isCodeSourceFile(b.path) ? 1 : 0;
      if (bCode !== aCode) return bCode - aCode;
      return a.path.localeCompare(b.path);
    });

    const truncatedTree =
      Boolean(treeData.truncated) || prioritizedItems.length > MAX_INDEXED_FILES;
    const indexedItems = prioritizedItems
      .slice(0, MAX_INDEXED_FILES)
      .sort((a, b) => a.path.localeCompare(b.path));

    const indexedPaths = indexedItems.map((item) => item.path);
    const primaryLanguage = computePrimaryLanguage(indexedPaths);
    const defaultTargetPaths = selectDefaultTargetPaths(indexedPaths, 3);
    const eagerSet = new Set(defaultTargetPaths);

    // Eagerly hydrate only defaultTargetPaths (max 3 files) for instant preview
    const eagerContentMap = new Map<string, string>();
    await Promise.allSettled(
      defaultTargetPaths.map(async (filePath) => {
        const content = await fetchRawFile(owner, repo, branch, filePath);
        if (content !== null) {
          eagerContentMap.set(filePath, content);
        }
      })
    );

    const files: RepoFile[] = indexedItems.map((item) => {
      const eagerContent = eagerSet.has(item.path) ? eagerContentMap.get(item.path) : undefined;
      if (eagerContent !== undefined) {
        return {
          path: item.path,
          content: eagerContent,
          language: detectLanguage(item.path),
          lineCount: countLines(eagerContent.trimEnd()),
          sizeBytes: item.size ?? Buffer.byteLength(eagerContent, "utf8"),
          loaded: true,
        };
      }
      return {
        path: item.path,
        content: "",
        language: detectLanguage(item.path),
        lineCount: 0,
        sizeBytes: item.size,
        loaded: false,
      };
    });

    const langDisplay = formatLanguageDisplay(primaryLanguage);
    const techTags = Array.from(
      new Set(
        [langDisplay, meta.language, ...(meta.topics?.slice(0, 2) ?? [])].filter(
          (v): v is string => Boolean(v)
        )
      )
    );

    const repository: Repository = {
      id: `github-${owner.toLowerCase()}-${repo.toLowerCase()}`,
      name: meta.name || repo,
      source: "github",
      repoUrl: `https://github.com/${owner}/${repo}`,
      owner,
      repoName: repo,
      branch,
      defaultBranch: branch,
      totalRepoFiles: files.length,
      truncatedTree,
      primaryLanguage,
      description: meta.description?.trim() || `Imported from ${owner}/${repo} (${branch})`,
      domainTag: langDisplay !== "Text" ? langDisplay : meta.language || "GitHub Repo",
      techTags: techTags.length > 0 ? techTags : ["GitHub"],
      files,
      defaultTargetPaths,
    };

    return NextResponse.json(repository, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Network error while contacting GitHub.";
    return NextResponse.json(
      { error: `Failed to fetch repository from GitHub: ${message}` },
      { status: 502 }
    );
  }
}
