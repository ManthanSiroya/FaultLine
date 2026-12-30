import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { RepoFile } from "@/types/assessment";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "out",
  "target",
  "bin",
  "obj",
  "__pycache__",
  ".venv",
  "venv",
  "vendor",
  ".idea",
  ".vscode",
]);

const IGNORED_FILENAMES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "cargo.lock",
  "poetry.lock",
  "go.sum",
  ".ds_store",
  "thumbs.db",
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".bmp",
  ".ico",
  ".tiff",
  ".avif",
  ".psd",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".bz2",
  ".xz",
  ".7z",
  ".rar",
  ".wasm",
  ".so",
  ".dylib",
  ".dll",
  ".exe",
  ".o",
  ".obj",
  ".a",
  ".lib",
  ".class",
  ".jar",
  ".war",
  ".pyc",
  ".pyo",
  ".whl",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".eot",
  ".mp3",
  ".mp4",
  ".wav",
  ".ogg",
  ".webm",
  ".mov",
  ".avi",
  ".sqlite",
  ".sqlite3",
  ".db",
  ".bin",
  ".dat",
  ".dmg",
  ".iso",
  ".pb",
  ".onnx",
  ".pt",
  ".pth",
]);

const CODE_SOURCE_EXTENSIONS = new Set([
  ".c",
  ".h",
  ".cpp",
  ".cc",
  ".cxx",
  ".hpp",
  ".hh",
  ".hxx",
  ".py",
  ".java",
  ".kt",
  ".kts",
  ".scala",
  ".go",
  ".rs",
  ".cs",
  ".rb",
  ".php",
  ".swift",
  ".dart",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".sql",
]);

const JS_TS_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

const DOC_OR_TEMPLATE_DIRS = new Set([
  ".github",
  "docs",
  "doc",
  "documentation",
  "wiki",
]);

const PRIMARY_CORE_DIRS = new Set([
  "src",
  "lib",
  "core",
  "app",
  "pkg",
  "internal",
  "cmd",
]);

const SECONDARY_CORE_DIRS = new Set([
  "include",
  "modules",
  "features",
]);

const MANIFEST_BASENAMES = new Set([
  "cmakelists.txt",
  "makefile",
  "package.json",
  "requirements.txt",
  "pyproject.toml",
  "cargo.toml",
  "go.mod",
  "pom.xml",
]);

function getBaseName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  return normalized.slice(normalized.lastIndexOf("/") + 1);
}

function getExtension(filePath: string): string {
  const base = getBaseName(filePath);
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0) return "";
  return base.slice(dotIdx).toLowerCase();
}

export function detectLanguage(filePath: string): string {
  const base = getBaseName(filePath).toLowerCase();
  if (base === "makefile" || base === "gnumakefile" || base.endsWith(".mk")) {
    return "makefile";
  }
  if (base === "cmakelists.txt" || base.endsWith(".cmake")) {
    return "cmake";
  }
  if (base === "dockerfile" || base.startsWith("dockerfile.")) {
    return "dockerfile";
  }

  const ext = getExtension(filePath);
  switch (ext) {
    case ".c":
    case ".h":
      return "c";
    case ".cpp":
    case ".cc":
    case ".cxx":
    case ".hpp":
    case ".hh":
    case ".hxx":
      return "cpp";
    case ".py":
      return "python";
    case ".java":
      return "java";
    case ".kt":
    case ".kts":
      return "kotlin";
    case ".scala":
      return "scala";
    case ".go":
      return "go";
    case ".rs":
      return "rust";
    case ".cs":
      return "csharp";
    case ".rb":
      return "ruby";
    case ".php":
      return "php";
    case ".swift":
      return "swift";
    case ".dart":
      return "dart";
    case ".ts":
    case ".tsx":
      return "typescript";
    case ".js":
    case ".jsx":
    case ".mjs":
    case ".cjs":
      return "javascript";
    case ".html":
    case ".htm":
      return "html";
    case ".css":
      return "css";
    case ".scss":
    case ".sass":
      return "scss";
    case ".sql":
      return "sql";
    case ".sh":
    case ".bash":
    case ".zsh":
      return "shell";
    case ".json":
    case ".jsonc":
      return "json";
    case ".yaml":
    case ".yml":
      return "yaml";
    case ".toml":
    case ".ini":
    case ".cfg":
      return "ini";
    case ".xml":
    case ".svg":
      return "xml";
    case ".md":
    case ".mdx":
      return "markdown";
    default:
      return "plaintext";
  }
}

const LANGUAGE_DISPLAY_LABELS: Record<string, string> = {
  c: "C",
  cpp: "C++",
  python: "Python",
  java: "Java",
  kotlin: "Kotlin",
  scala: "Scala",
  go: "Go",
  rust: "Rust",
  csharp: "C#",
  ruby: "Ruby",
  php: "PHP",
  swift: "Swift",
  dart: "Dart",
  typescript: "TypeScript",
  javascript: "JavaScript",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  sql: "SQL",
  shell: "Shell",
  json: "JSON",
  yaml: "YAML",
  ini: "TOML/INI",
  xml: "XML",
  markdown: "Markdown",
  makefile: "Makefile",
  cmake: "CMake",
  dockerfile: "Dockerfile",
  plaintext: "Text",
};

export function formatLanguageDisplay(lang: string): string {
  return LANGUAGE_DISPLAY_LABELS[lang.toLowerCase()] ?? lang.toUpperCase();
}

export function getShortLanguageLabel(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx")) return "TSX";
  if (lower.endsWith(".jsx")) return "JSX";
  return formatLanguageDisplay(detectLanguage(filePath));
}

export function isIgnoredRepoPath(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return true;

  const fileName = segments[segments.length - 1].toLowerCase();
  if (IGNORED_FILENAMES.has(fileName)) return true;
  if (fileName.endsWith(".min.js") || fileName.endsWith(".min.css")) return true;

  for (const segment of segments.slice(0, -1)) {
    if (IGNORED_DIRS.has(segment.toLowerCase())) return true;
  }

  const ext = getExtension(fileName);
  if (BINARY_EXTENSIONS.has(ext)) return true;

  return false;
}

export function isTestFilePath(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  const base = getBaseName(normalized);
  return (
    normalized.includes("__tests__/") ||
    normalized.includes("/tests/") ||
    normalized.startsWith("tests/") ||
    normalized.includes("/test/") ||
    normalized.startsWith("test/") ||
    normalized.includes(".test.") ||
    normalized.includes(".spec.") ||
    base.startsWith("test_") ||
    base.endsWith("_test.py") ||
    base.endsWith("_test.go") ||
    base.endsWith("_test.c") ||
    base.endsWith("_test.cc") ||
    base.endsWith("_test.cpp") ||
    base.endsWith("_test.rs") ||
    base.endsWith("test.java") ||
    base.endsWith("tests.java") ||
    base.endsWith("spec.scala") ||
    base.endsWith("test.kt")
  );
}

export function isCodeSourceFile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return false;

  const fileName = segments[segments.length - 1];
  for (const dir of segments.slice(0, -1)) {
    if (DOC_OR_TEMPLATE_DIRS.has(dir)) return false;
  }

  if (
    segments.includes("benchmarks") &&
    (fileName.startsWith("readme") || fileName.endsWith(".md"))
  ) {
    return false;
  }

  const ext = getExtension(fileName);
  return CODE_SOURCE_EXTENSIONS.has(ext);
}

export function isJsTsExtension(filePath: string): boolean {
  return JS_TS_EXTENSIONS.has(getExtension(filePath));
}

export function isJsTsAssessment(
  targetPaths: string[],
  files: Pick<RepoFile, "path">[]
): boolean {
  const codeTargets = targetPaths.filter((p) => isCodeSourceFile(p));
  if (codeTargets.length > 0) {
    return codeTargets.every((p) => isJsTsExtension(p));
  }

  const fallback = targetPaths.length > 0 ? targetPaths : files.map((f) => f.path);
  const codeFallback = fallback.filter((p) => isCodeSourceFile(p));
  if (codeFallback.length > 0) {
    const primary = computePrimaryLanguage(codeFallback);
    return primary === "typescript" || primary === "javascript";
  }

  return false;
}

export function computePrimaryLanguage(paths: string[]): string {
  const counts = new Map<string, number>();

  for (const p of paths) {
    if (!isCodeSourceFile(p)) continue;
    const lang = detectLanguage(p);
    if (lang === "plaintext" || lang === "markdown") continue;
    counts.set(lang, (counts.get(lang) ?? 0) + 1);
  }

  let bestLang = "";
  let bestCount = 0;
  for (const [lang, count] of counts.entries()) {
    if (count > bestCount) {
      bestLang = lang;
      bestCount = count;
    }
  }

  if (bestLang) return bestLang;

  // Secondary pass: infer from any readable file if repo has zero code files
  for (const p of paths) {
    const lang = detectLanguage(p);
    if (lang !== "plaintext") return lang;
  }
  return "plaintext";
}

export function scoreRepoFileForTargeting(filePath: string): number {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  const segments = normalized.split("/").filter(Boolean);
  const base = segments[segments.length - 1] ?? normalized;
  const depth = segments.length;

  if (!isCodeSourceFile(filePath)) return -1000;
  if (isTestFilePath(filePath)) return -50;
  if (
    base.startsWith("license") ||
    base.startsWith("code_of_conduct") ||
    base.startsWith("contributing")
  ) {
    return -1000;
  }

  let score = 100;

  const firstDir = segments[0];
  if (firstDir && PRIMARY_CORE_DIRS.has(firstDir)) {
    score += 72;
  } else if (firstDir && SECONDARY_CORE_DIRS.has(firstDir)) {
    score += 58;
  } else if (segments.slice(0, -1).some((d) => PRIMARY_CORE_DIRS.has(d))) {
    score += 50;
  } else if (segments.slice(0, -1).some((d) => SECONDARY_CORE_DIRS.has(d))) {
    score += 40;
  }

  if (
    normalized.includes("/services/") ||
    normalized.includes("/controllers/") ||
    normalized.includes("/store/") ||
    normalized.includes("/core/") ||
    normalized.includes("/engine/")
  ) {
    score += 18;
  }

  // Favor implementation files slightly ahead of pure header declarations
  const ext = getExtension(filePath);
  if (ext === ".h" || ext === ".hpp" || ext === ".hh" || ext === ".hxx") {
    score -= 8;
  }

  if (base.endsWith(".d.ts")) {
    score -= 40;
  }

  score -= Math.min(depth, 10) * 2;
  return score;
}

export function selectDefaultTargetPaths(paths: string[], maxTargets = 3): string[] {
  const codeCandidates = paths
    .filter((p) => isCodeSourceFile(p) && !isTestFilePath(p))
    .sort((a, b) => {
      const diff = scoreRepoFileForTargeting(b) - scoreRepoFileForTargeting(a);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

  if (codeCandidates.length > 0) {
    return codeCandidates.slice(0, maxTargets);
  }

  const anyCode = paths.filter((p) => isCodeSourceFile(p)).sort();
  if (anyCode.length > 0) {
    return anyCode.slice(0, maxTargets);
  }

  const nonMeta = paths
    .filter((p) => {
      const lower = p.toLowerCase();
      return !lower.startsWith(".github/") && !lower.includes("/.github/");
    })
    .sort();
  return (nonMeta.length > 0 ? nonMeta : [...paths].sort()).slice(0, maxTargets);
}

export function discoverConnectedContextPaths(
  allFiles: Pick<RepoFile, "path">[],
  targetPaths: string[],
  maxExtra = 8
): string[] {
  const targetSet = new Set(targetPaths);
  const allPaths = allFiles.map((f) => f.path);
  const extras: string[] = [];
  const added = new Set<string>();

  const tryAdd = (filePath: string) => {
    if (extras.length >= maxExtra) return;
    if (targetSet.has(filePath) || added.has(filePath)) return;
    added.add(filePath);
    extras.push(filePath);
  };

  // Extract stems and directories from target paths
  const targetStems = new Set<string>();
  const targetDirs = new Set<string>();
  for (const t of targetPaths) {
    const norm = t.replace(/\\/g, "/");
    const lastSlash = norm.lastIndexOf("/");
    targetDirs.add(lastSlash === -1 ? "" : norm.slice(0, lastSlash));
    const base = getBaseName(norm);
    const ext = getExtension(base);
    const stem = (ext ? base.slice(0, -ext.length) : base).toLowerCase();
    if (stem.length >= 2) targetStems.add(stem);
  }

  // 1. Matching header/source pairs across the repo (e.g., foo.h/foo.hpp <-> foo.c/foo.cpp)
  for (const p of allPaths) {
    const base = getBaseName(p);
    const ext = getExtension(base);
    const stem = (ext ? base.slice(0, -ext.length) : base).toLowerCase();
    if (isCodeSourceFile(p) && !isTestFilePath(p) && targetStems.has(stem)) {
      tryAdd(p);
    }
  }

  // 2. Root build/manifest files
  for (const p of allPaths) {
    if (!p.includes("/") && MANIFEST_BASENAMES.has(p.toLowerCase())) {
      tryAdd(p);
    }
  }

  // 3. Same-directory sibling source files
  for (const p of allPaths) {
    if (!isCodeSourceFile(p) || isTestFilePath(p)) continue;
    const norm = p.replace(/\\/g, "/");
    const lastSlash = norm.lastIndexOf("/");
    const dir = lastSlash === -1 ? "" : norm.slice(0, lastSlash);
    if (targetDirs.has(dir)) {
      tryAdd(p);
    }
  }

  // 4. Existing test files referencing similar stems
  for (const p of allPaths) {
    if (!isTestFilePath(p)) continue;
    const lower = getBaseName(p).toLowerCase();
    for (const stem of targetStems) {
      if (lower.includes(stem)) {
        tryAdd(p);
        break;
      }
    }
  }

  return extras;
}

export function formatByteSize(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function countLines(content: string): number {
  if (!content) return 0;
  return content.split(/\r\n|\r|\n/).length;
}
