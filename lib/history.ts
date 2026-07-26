import type { AnalysisResult, HistoryEntry, TaskId } from "./types";

const STORAGE_KEY = "codelens.history.v1";
const MAX_ENTRIES = 20;
const MAX_CODE_STORE = 100_000;

export async function hashCode(code: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(code);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 16);
  }
  let h = 0;
  for (let i = 0; i < code.length; i++) {
    h = (Math.imul(31, h) + code.charCodeAt(i)) | 0;
  }
  return `h${Math.abs(h).toString(16)}`;
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  if (typeof window === "undefined") return;
  let list = entries.slice(0, MAX_ENTRIES);
  while (list.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, Math.max(0, list.length - 1));
    }
  }
}

export function clearHistory(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function appendHistory(input: {
  filename: string;
  language: string;
  tasks: TaskId[];
  code: string;
  result?: AnalysisResult;
  error?: string;
  repoMode?: boolean;
}): Promise<HistoryEntry[]> {
  const codeHash = await hashCode(input.code);
  const entry: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    filename: input.filename,
    language: input.language,
    tasks: input.tasks,
    result: input.result,
    error: input.error,
    codeHash,
    code: input.code.length < MAX_CODE_STORE ? input.code : undefined,
    repoMode: input.repoMode,
  };
  const next = [entry, ...loadHistory()].slice(0, MAX_ENTRIES);
  saveHistory(next);
  return next;
}
