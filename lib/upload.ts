import { detectLanguage, isLikelyTextFile, looksBinary } from "./language";
import type { CodeFile, UploadNotice } from "./types";

/** Per-file and total payload caps for a reliable local app. */
export const MAX_FILE_BYTES = 200_000; // 200 KB
export const MAX_TOTAL_BYTES = 2_000_000; // 2 MB
export const MAX_FILE_COUNT = 100;

/** Repo-mode analysis caps (stricter send limits). */
export const REPO_MAX_FILES = 8;
export const REPO_MAX_TOTAL_BYTES = 400_000; // 400 KB

const SKIP_PATH_SEGMENTS = [
  "/node_modules/",
  "/.git/",
  "/dist/",
  "/build/",
  "/.next/",
];

function makeId(path: string): string {
  return `${path}::${Math.random().toString(36).slice(2, 9)}`;
}

function relativePath(file: File): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (rel && rel.length > 0) return rel.replace(/\\/g, "/");
  return file.name;
}

function normalizePath(path: string): string {
  return `/${path.replace(/\\/g, "/").replace(/^\/+/, "")}/`;
}

export function shouldSkipPath(path: string): boolean {
  const normalized = normalizePath(path);
  return SKIP_PATH_SEGMENTS.some((seg) => normalized.includes(seg));
}

export interface ProcessFilesResult {
  files: CodeFile[];
  notices: UploadNotice[];
}

/**
 * Read FileList in the browser with size/type/path filters.
 * Never sends binaries; caps size; reports skips/truncations.
 */
export async function processUploadedFiles(
  fileList: FileList | File[]
): Promise<ProcessFilesResult> {
  const files: CodeFile[] = [];
  const notices: UploadNotice[] = [];
  const list = Array.from(fileList);

  let totalBytes = 0;
  let skippedBinary = 0;
  let skippedSize = 0;
  let skippedPath = 0;
  let skippedEmpty = 0;
  let truncatedCount = 0;
  let skippedTotal = 0;

  for (const file of list) {
    if (files.length >= MAX_FILE_COUNT) {
      skippedTotal += 1;
      continue;
    }

    const path = relativePath(file);
    const name = file.name;

    if (shouldSkipPath(path)) {
      skippedPath += 1;
      continue;
    }

    if (!isLikelyTextFile(name)) {
      skippedBinary += 1;
      continue;
    }

    if (file.size > MAX_FILE_BYTES * 4) {
      skippedSize += 1;
      continue;
    }

    let text: string;
    try {
      text = await file.text();
    } catch {
      skippedBinary += 1;
      continue;
    }

    if (looksBinary(text)) {
      skippedBinary += 1;
      continue;
    }

    if (!text.trim()) {
      skippedEmpty += 1;
      continue;
    }

    let truncated = false;
    if (text.length > MAX_FILE_BYTES) {
      text = text.slice(0, MAX_FILE_BYTES);
      truncated = true;
      truncatedCount += 1;
    }

    if (totalBytes + text.length > MAX_TOTAL_BYTES) {
      skippedTotal += 1;
      continue;
    }

    totalBytes += text.length;
    files.push({
      id: makeId(path),
      name,
      path,
      content: text,
      language: detectLanguage(name),
      size: text.length,
      truncated,
    });
  }

  if (skippedBinary > 0) {
    notices.push({
      type: "skipped",
      message: `Skipped ${skippedBinary} binary or non-source file${skippedBinary === 1 ? "" : "s"}.`,
    });
  }
  if (skippedPath > 0) {
    notices.push({
      type: "skipped",
      message: `Skipped ${skippedPath} file${skippedPath === 1 ? "" : "s"} in ignored paths (node_modules, .git, dist, build, .next).`,
    });
  }
  if (skippedEmpty > 0) {
    notices.push({
      type: "skipped",
      message: `Skipped ${skippedEmpty} empty file${skippedEmpty === 1 ? "" : "s"}.`,
    });
  }
  if (skippedSize > 0) {
    notices.push({
      type: "skipped",
      message: `Skipped ${skippedSize} file${skippedSize === 1 ? "" : "s"} over the size limit (${formatBytes(MAX_FILE_BYTES * 4)}).`,
    });
  }
  if (truncatedCount > 0) {
    notices.push({
      type: "truncated",
      message: `Truncated ${truncatedCount} file${truncatedCount === 1 ? "" : "s"} to ${formatBytes(MAX_FILE_BYTES)} each.`,
    });
  }
  if (skippedTotal > 0) {
    notices.push({
      type: "skipped",
      message: `Skipped ${skippedTotal} file${skippedTotal === 1 ? "" : "s"} due to total payload or count limits (${formatBytes(MAX_TOTAL_BYTES)}, max ${MAX_FILE_COUNT} files).`,
    });
  }
  if (files.length === 0 && list.length > 0) {
    notices.push({
      type: "info",
      message:
        "No text/source files were loaded. Try .js, .ts, .py, or other source extensions.",
    });
  } else if (files.length > 0) {
    notices.push({
      type: "info",
      message: `Loaded ${files.length} file${files.length === 1 ? "" : "s"} (${formatBytes(totalBytes)}).`,
    });
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, notices };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Pick files for repo-mode analysis with entrypoint preference. */
export function selectRepoFiles(files: CodeFile[]): {
  selected: CodeFile[];
  total: number;
  capped: boolean;
} {
  const scored = files.map((f) => ({
    file: f,
    score: repoScore(f.path),
  }));
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.file.size - b.file.size;
  });

  const selected: CodeFile[] = [];
  let total = 0;
  for (const { file } of scored) {
    if (selected.length >= REPO_MAX_FILES) break;
    if (total + file.content.length > REPO_MAX_TOTAL_BYTES) continue;
    selected.push(file);
    total += file.content.length;
  }

  return {
    selected,
    total: files.length,
    capped: selected.length < files.length,
  };
}

function repoScore(path: string): number {
  const lower = path.toLowerCase();
  const base = lower.split("/").pop() || lower;
  let score = 0;
  if (/^(main|index|app|server|cli)\./.test(base)) score += 50;
  if (lower.includes("/src/")) score += 20;
  if (lower.includes("/app/")) score += 15;
  if (lower.includes("/lib/")) score += 10;
  if (/\.(test|spec)\./.test(base)) score -= 30;
  if (base.endsWith(".md") || base.endsWith(".json")) score -= 10;
  return score;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function testFilenameFor(sourceName: string, language: string): string {
  const base = sourceName.replace(/\.[^.]+$/, "") || "code";
  const lang = language.toLowerCase();
  if (lang === "python") return `test_${base}.py`;
  if (lang === "typescript" || lang === "tsx") return `${base}.test.ts`;
  if (lang === "javascript" || lang === "jsx") return `${base}.test.js`;
  if (lang === "go") return `${base}_test.go`;
  return `${base}.test.txt`;
}
