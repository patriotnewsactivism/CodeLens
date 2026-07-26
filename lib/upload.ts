import { detectLanguage, isLikelyTextFile, looksBinary } from "./language";
import type { CodeFile, UploadNotice } from "./types";

/** Per-file and total payload caps for a reliable local demo. */
export const MAX_FILE_BYTES = 200_000; // ~200 KB
export const MAX_TOTAL_BYTES = 2_000_000; // ~2 MB
export const MAX_FILE_COUNT = 80;

function makeId(path: string): string {
  return `${path}::${Math.random().toString(36).slice(2, 9)}`;
}

function relativePath(file: File): string {
  // webkitRelativePath is set for directory picks; otherwise use name
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (rel && rel.length > 0) return rel.replace(/\\/g, "/");
  return file.name;
}

export interface ProcessFilesResult {
  files: CodeFile[];
  notices: UploadNotice[];
}

/**
 * Read FileList in the browser with size/type filters.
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
  let truncatedCount = 0;
  let skippedTotal = 0;

  for (const file of list) {
    if (files.length >= MAX_FILE_COUNT) {
      skippedTotal += 1;
      continue;
    }

    const path = relativePath(file);
    const name = file.name;

    if (!isLikelyTextFile(name)) {
      skippedBinary += 1;
      continue;
    }

    if (file.size > MAX_FILE_BYTES * 4) {
      // Extremely large — skip entirely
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
      message: "No text/source files were loaded. Try .js, .ts, .py, or other source extensions.",
    });
  } else if (files.length > 0) {
    notices.push({
      type: "info",
      message: `Loaded ${files.length} file${files.length === 1 ? "" : "s"} (${formatBytes(totalBytes)}).`,
    });
  }

  // Stable sort by path
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, notices };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
