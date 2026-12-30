import { countLines } from "@/lib/utils";
import type { RepoFile } from "@/types/assessment";

export interface FilePatch {
  path: string;
  originalSnippet: string;
  replacementSnippet: string;
}

export interface FailedPatchInfo {
  path: string;
  reason: string;
}

export interface ApplyPatchesResult {
  updatedFiles: RepoFile[];
  appliedPaths: string[];
  failedPatches: FailedPatchInfo[];
}

function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/^\.\//, "").trim();
}

function detectEol(content: string): "\r\n" | "\n" {
  return content.includes("\r\n") ? "\r\n" : "\n";
}

function reindentReplacement(replacement: string, targetIndent: string, sourceIndent: string): string {
  const repLines = replacement.split("\n");
  return repLines
    .map((line) => {
      if (!line.trim()) return line;
      if (sourceIndent.length === 0) {
        return targetIndent + line;
      }
      if (line.startsWith(sourceIndent)) {
        return targetIndent + line.slice(sourceIndent.length);
      }
      return line;
    })
    .join("\n");
}

function applySingleSnippet(
  content: string,
  originalSnippet: string,
  replacementSnippet: string
): { nextContent: string; matched: boolean; reason?: string } {
  if (!originalSnippet || originalSnippet.trim().length === 0) {
    return {
      nextContent: content,
      matched: false,
      reason: "originalSnippet was empty.",
    };
  }

  // 1. Exact substring match
  const exactIdx = content.indexOf(originalSnippet);
  if (exactIdx !== -1) {
    const nextContent =
      content.slice(0, exactIdx) +
      replacementSnippet +
      content.slice(exactIdx + originalSnippet.length);
    return { nextContent, matched: true };
  }

  // 2. Line-ending normalized match (\r\n -> \n)
  const eol = detectEol(content);
  const normContent = content.replace(/\r\n/g, "\n");
  const normOrig = originalSnippet.replace(/\r\n/g, "\n");
  const normRep = replacementSnippet.replace(/\r\n/g, "\n");

  const normIdx = normContent.indexOf(normOrig);
  if (normIdx !== -1) {
    const patchedNorm =
      normContent.slice(0, normIdx) +
      normRep +
      normContent.slice(normIdx + normOrig.length);
    const restored = eol === "\r\n" ? patchedNorm.replace(/\n/g, "\r\n") : patchedNorm;
    return { nextContent: restored, matched: true };
  }

  // 3. Trimmed-line sequence match (tolerates minor leading/trailing whitespace drift)
  const contentLines = normContent.split("\n");
  const snippetLines = normOrig.split("\n");

  // Drop trailing blank line emitted by models wrapping snippets with newline
  while (snippetLines.length > 1 && snippetLines[snippetLines.length - 1].trim() === "") {
    snippetLines.pop();
  }
  while (snippetLines.length > 1 && snippetLines[0].trim() === "") {
    snippetLines.shift();
  }

  const trimmedSnippet = snippetLines.map((line) => line.trim());
  const nonEmptyCount = trimmedSnippet.filter((l) => l.length > 0).length;
  if (nonEmptyCount === 0 || snippetLines.length > contentLines.length) {
    return {
      nextContent: content,
      matched: false,
      reason: "Snippet did not match any lines in the target file.",
    };
  }

  for (let start = 0; start <= contentLines.length - snippetLines.length; start++) {
    let allMatch = true;
    for (let offset = 0; offset < snippetLines.length; offset++) {
      if (contentLines[start + offset].trim() !== trimmedSnippet[offset]) {
        allMatch = false;
        break;
      }
    }

    if (allMatch) {
      const firstContentNonEmpty = contentLines
        .slice(start, start + snippetLines.length)
        .find((l) => l.trim().length > 0);
      const firstSnippetNonEmpty = snippetLines.find((l) => l.trim().length > 0);

      const targetIndent = firstContentNonEmpty?.match(/^[ \t]*/)?.[0] ?? "";
      const sourceIndent = firstSnippetNonEmpty?.match(/^[ \t]*/)?.[0] ?? "";

      const normalizedRepClean = normRep.replace(/\n+$/, "");
      const indentedRep =
        targetIndent !== sourceIndent
          ? reindentReplacement(normalizedRepClean, targetIndent, sourceIndent)
          : normalizedRepClean;

      const nextLines = [
        ...contentLines.slice(0, start),
        ...indentedRep.split("\n"),
        ...contentLines.slice(start + snippetLines.length),
      ];
      const joined = nextLines.join("\n");
      const restored = eol === "\r\n" ? joined.replace(/\n/g, "\r\n") : joined;
      return { nextContent: restored, matched: true };
    }
  }

  return {
    nextContent: content,
    matched: false,
    reason: "Snippet could not be located even with normalized whitespace matching.",
  };
}

export function applySurgicalPatches(
  files: RepoFile[],
  patches: FilePatch[]
): ApplyPatchesResult {
  const patchesByPath = new Map<string, FilePatch[]>();
  for (const patch of patches) {
    if (!patch || typeof patch.path !== "string") continue;
    const normPath = normalizePath(patch.path);
    const list = patchesByPath.get(normPath) ?? [];
    list.push({
      path: normPath,
      originalSnippet: patch.originalSnippet ?? "",
      replacementSnippet: patch.replacementSnippet ?? "",
    });
    patchesByPath.set(normPath, list);
  }

  const appliedPathSet = new Set<string>();
  const failedPatches: FailedPatchInfo[] = [];
  const existingPathSet = new Set(files.map((f) => normalizePath(f.path)));

  // Record patches targeting non-existent files
  for (const [normPath, list] of patchesByPath.entries()) {
    if (!existingPathSet.has(normPath)) {
      for (const _ of list) {
        failedPatches.push({
          path: normPath,
          reason: `Target file "${normPath}" does not exist in repository.`,
        });
      }
    }
  }

  const updatedFiles = files.map((file) => {
    const normPath = normalizePath(file.path);
    const filePatches = patchesByPath.get(normPath);
    if (!filePatches || filePatches.length === 0) {
      return { ...file };
    }

    if (file.loaded === false) {
      failedPatches.push({
        path: normPath,
        reason: `Target file "${normPath}" is not hydrated.`,
      });
      return { ...file };
    }

    let currentContent = file.content;
    let fileChanged = false;

    for (const patch of filePatches) {
      const outcome = applySingleSnippet(
        currentContent,
        patch.originalSnippet,
        patch.replacementSnippet
      );
      if (outcome.matched) {
        currentContent = outcome.nextContent;
        fileChanged = true;
      } else {
        failedPatches.push({
          path: normPath,
          reason: outcome.reason ?? "Patch snippet did not match.",
        });
      }
    }

    if (!fileChanged) {
      return { ...file };
    }

    appliedPathSet.add(file.path);
    const normalizedEnd = currentContent.endsWith("\n") ? currentContent : `${currentContent}\n`;
    return {
      ...file,
      content: normalizedEnd,
      lineCount: countLines(normalizedEnd.trimEnd()),
      loaded: true,
    };
  });

  return {
    updatedFiles,
    appliedPaths: Array.from(appliedPathSet),
    failedPatches,
  };
}

export function truncateContextFile(content: string, maxLines = 220): string {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  if (lines.length <= maxLines) return content;

  const headCount = Math.ceil(maxLines * 0.65);
  const tailCount = Math.max(10, maxLines - headCount);
  const omitted = lines.length - headCount - tailCount;

  if (omitted <= 0) return content;

  return [
    ...lines.slice(0, headCount),
    `// ... [truncated ${omitted} lines for context budget]`,
    ...lines.slice(lines.length - tailCount),
  ].join("\n");
}
