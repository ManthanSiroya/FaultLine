import { NextResponse } from "next/server";
import { countLines, detectLanguage } from "@/lib/utils";
import type { RepoFile } from "@/types/assessment";

const MAX_PATHS_PER_REQUEST = 20;
const MAX_BLOB_BYTES = 250_000;
const CONCURRENCY = 6;

interface GitHubFileRequestBody {
  owner?: unknown;
  repo?: unknown;
  branch?: unknown;
  paths?: unknown;
}

function encodePathSegments(filePath: string): string {
  return filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function isSafeSegment(value: string): boolean {
  return (
    value.length > 0 &&
    value !== "." &&
    value !== ".." &&
    /^[A-Za-z0-9._-]+$/.test(value)
  );
}

function normalizeAndValidatePath(rawPath: string): string | null {
  if (typeof rawPath !== "string") return null;
  if (rawPath.includes("\u0000") || rawPath.includes("\\")) return null;
  const trimmed = rawPath.trim().replace(/^\/+/, "");
  if (!trimmed) return null;

  const segments = trimmed.split("/");
  if (segments.some((s) => !s || s === "." || s === "..")) {
    return null;
  }

  return segments.join("/");
}

function buildHeaders(accept: string): HeadersInit {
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

async function hydrateSingleFile(
  owner: string,
  repo: string,
  branch: string,
  filePath: string
): Promise<RepoFile | null> {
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
  const sizeBytes = Buffer.byteLength(content, "utf8");
  if (sizeBytes > MAX_BLOB_BYTES || content.includes("\u0000")) {
    return null;
  }

  return {
    path: filePath,
    content,
    language: detectLanguage(filePath),
    lineCount: countLines(content.trimEnd()),
    sizeBytes,
    loaded: true,
  };
}

export async function POST(request: Request) {
  let body: GitHubFileRequestBody;
  try {
    body = (await request.json()) as GitHubFileRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const owner = typeof body.owner === "string" ? body.owner.trim() : "";
  const repo = typeof body.repo === "string" ? body.repo.trim() : "";
  const branch = typeof body.branch === "string" ? body.branch.trim() : "";

  if (
    !isSafeSegment(owner) ||
    !isSafeSegment(repo) ||
    !branch ||
    branch.includes("..") ||
    /[\u0000-\u001F\s]/.test(branch)
  ) {
    return NextResponse.json(
      { error: "Valid owner, repo, and branch parameters are required." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.paths) || body.paths.length === 0) {
    return NextResponse.json(
      { error: "Provide 1 to 20 file paths to hydrate." },
      { status: 400 }
    );
  }

  const uniquePaths: string[] = [];
  const seen = new Set<string>();
  for (const raw of body.paths) {
    const normalized = normalizeAndValidatePath(raw);
    if (!normalized) {
      return NextResponse.json(
        { error: "Invalid or unsafe file path detected in hydration request." },
        { status: 400 }
      );
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      uniquePaths.push(normalized);
    }
  }

  if (uniquePaths.length > MAX_PATHS_PER_REQUEST) {
    return NextResponse.json(
      { error: `Maximum ${MAX_PATHS_PER_REQUEST} file paths allowed per hydration request.` },
      { status: 400 }
    );
  }

  const files: RepoFile[] = [];
  const failedPaths: string[] = [];

  for (let i = 0; i < uniquePaths.length; i += CONCURRENCY) {
    const batch = uniquePaths.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((filePath) => hydrateSingleFile(owner, repo, branch, filePath))
    );

    results.forEach((result, idx) => {
      const targetPath = batch[idx];
      if (result.status === "fulfilled" && result.value) {
        files.push(result.value);
      } else {
        failedPaths.push(targetPath);
      }
    });
  }

  return NextResponse.json(
    { files, failedPaths },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
