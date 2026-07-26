import type { AnalysisResult, TaskId } from "./types";
import { TASKS } from "./types";

export interface ParseSuccess {
  ok: true;
  result: AnalysisResult;
  missingTasks: TaskId[];
}

export interface ParseFailure {
  ok: false;
  rawText: string;
  error: string;
}

/**
 * Robust JSON extraction from model text:
 * 1) JSON.parse full text
 * 2) strip markdown fences, parse again
 * 3) substring from first { to last }, parse again
 */
export function parseAnalysisJson(
  rawText: string,
  requestedTasks: TaskId[]
): ParseSuccess | ParseFailure {
  const attempts: string[] = [];

  const trimmed = rawText.trim();
  attempts.push(trimmed);

  const fenced = trimmed
    .replace(/^```(?:json|JSON)?\s*\r?\n?/m, "")
    .replace(/\r?\n?```\s*$/m, "")
    .trim();
  if (fenced !== trimmed) attempts.push(fenced);

  const globalFence = trimmed
    .replace(/```(?:json|JSON)?\s*([\s\S]*?)```/g, "$1")
    .trim();
  if (globalFence !== trimmed && globalFence !== fenced) attempts.push(globalFence);

  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first !== -1 && last > first) {
    attempts.push(trimmed.slice(first, last + 1));
  }

  let parsed: unknown = null;
  let lastError = "Unable to parse JSON";

  for (const attempt of attempts) {
    try {
      parsed = JSON.parse(attempt);
      break;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
  }

  if (parsed === null || typeof parsed !== "object") {
    return {
      ok: false,
      rawText,
      error: `JSON parse failed: ${lastError}`,
    };
  }

  const obj = parsed as Record<string, unknown>;
  const result: AnalysisResult = {};

  if (typeof obj.explanation === "string") {
    result.explanation = obj.explanation;
  }

  if (typeof obj.repo_summary === "string") {
    result.repo_summary = obj.repo_summary;
  }

  if (obj.bug_fixes && typeof obj.bug_fixes === "object") {
    const bf = obj.bug_fixes as Record<string, unknown>;
    result.bug_fixes = {
      summary: typeof bf.summary === "string" ? bf.summary : "Bugs found",
      issues: Array.isArray(bf.issues)
        ? bf.issues.map((i) => String(i))
        : [],
      fixed_code: typeof bf.fixed_code === "string" ? bf.fixed_code : "",
    };
  }

  if (obj.tests && typeof obj.tests === "object") {
    const t = obj.tests as Record<string, unknown>;
    result.tests = {
      framework: typeof t.framework === "string" ? t.framework : "unknown",
      code: typeof t.code === "string" ? t.code : "",
    };
  }

  if (Array.isArray(obj.improvements)) {
    result.improvements = obj.improvements.map((i) => String(i));
  }

  const presentKeys = new Set<string>();
  if (result.explanation !== undefined) presentKeys.add("explanation");
  if (result.bug_fixes !== undefined) presentKeys.add("bug_fixes");
  if (result.tests !== undefined) presentKeys.add("tests");
  if (result.improvements !== undefined) presentKeys.add("improvements");

  const missingTasks = requestedTasks.filter((taskId) => {
    const cfg = TASKS.find((t) => t.id === taskId);
    if (!cfg) return false;
    return !presentKeys.has(cfg.responseKey);
  });

  return { ok: true, result, missingTasks };
}
