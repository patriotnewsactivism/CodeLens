import { NextRequest, NextResponse } from "next/server";
import {
  buildAnalysisPrompt,
  callGrok,
  GrokError,
  isApiKeyConfigured,
  missingKeyMessage,
} from "@/lib/grok";
import { parseAnalysisJson } from "@/lib/parse-response";
import type { AnalyzeError, AnalyzeRequest, ErrorCode, TaskId } from "@/lib/types";
import { TASKS } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const VALID_TASKS = new Set<TaskId>(TASKS.map((t) => t.id));
const MAX_CODE_CHARS = 200_000;
const MAX_REPO_FILES = 8;
const MAX_REPO_CHARS = 400_000;

function errorResponse(
  code: ErrorCode,
  message: string,
  httpStatus: number,
  extra?: Partial<AnalyzeError>
) {
  return NextResponse.json(
    {
      ok: false as const,
      error: {
        code,
        message,
        ...extra,
      },
    },
    { status: httpStatus }
  );
}

export async function POST(req: NextRequest) {
  if (!isApiKeyConfigured()) {
    return errorResponse("missing_api_key", missingKeyMessage(), 503);
  }

  let body: AnalyzeRequest;
  try {
    body = (await req.json()) as AnalyzeRequest;
  } catch {
    return errorResponse("bad_request", "Invalid JSON request body.", 400);
  }

  if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
    return errorResponse(
      "bad_request",
      "Select at least one analysis task.",
      400
    );
  }

  const unknown = body.tasks.filter((t) => !VALID_TASKS.has(t as TaskId));
  if (unknown.length > 0) {
    return errorResponse(
      "bad_request",
      `Unknown task id(s): ${unknown.join(", ")}`,
      400
    );
  }

  const tasks = body.tasks.filter((t): t is TaskId => VALID_TASKS.has(t as TaskId));
  if (tasks.length === 0) {
    return errorResponse(
      "bad_request",
      "Select at least one analysis task.",
      400
    );
  }

  const repoMode = Boolean(body.repoMode);
  const hasFiles = Array.isArray(body.files) && body.files.length > 0;
  const code = typeof body.code === "string" ? body.code : "";
  const language = typeof body.language === "string" ? body.language : "text";
  const filename =
    typeof body.filename === "string" ? body.filename : undefined;

  if (repoMode) {
    if (!hasFiles) {
      return errorResponse(
        "bad_request",
        "Repo mode requires a files array.",
        400
      );
    }
  } else {
    if (!code.trim()) {
      return errorResponse(
        "bad_request",
        "No code provided to analyze. Select a file first.",
        400
      );
    }
  }

  if (code.length > MAX_CODE_CHARS) {
    return errorResponse(
      "bad_request",
      `Code exceeds maximum length of ${MAX_CODE_CHARS} characters.`,
      400
    );
  }

  let files:
    | Array<{ path: string; language: string; content: string }>
    | undefined;

  if (repoMode && hasFiles) {
    let total = 0;
    const capped: Array<{ path: string; language: string; content: string }> =
      [];
    for (const f of body.files!.slice(0, MAX_REPO_FILES)) {
      const content = String(f.content || "").slice(0, 50_000);
      if (total + content.length > MAX_REPO_CHARS) break;
      total += content.length;
      capped.push({
        path: String(f.path || "file").slice(0, 500),
        language: String(f.language || "text").slice(0, 40),
        content,
      });
    }
    if (capped.length === 0) {
      return errorResponse(
        "bad_request",
        "No files remaining after repo-mode size caps.",
        400
      );
    }
    files = capped;
  }

  const singleCode = code.slice(0, MAX_CODE_CHARS);

  const prompt = buildAnalysisPrompt({
    code: singleCode,
    language,
    filename,
    tasks,
    files,
    repoMode,
  });

  try {
    const rawText = await callGrok(prompt);
    const parsed = parseAnalysisJson(rawText, tasks);

    if (!parsed.ok) {
      return NextResponse.json({
        ok: false as const,
        error: {
          code: "parse_error" as const,
          message: parsed.error,
          rawText: parsed.rawText,
        },
        parseError: true,
        rawText: parsed.rawText,
      });
    }

    return NextResponse.json({
      ok: true as const,
      result: parsed.result,
      requestedTasks: tasks,
      missingTasks: parsed.missingTasks,
    });
  } catch (err) {
    if (err instanceof GrokError) {
      const code: ErrorCode =
        err.code === "missing_api_key"
          ? "missing_api_key"
          : err.code === "upstream_timeout"
            ? "upstream_timeout"
            : err.code === "upstream_http"
              ? "upstream_http"
              : "unknown";
      const http =
        err.status >= 400 && err.status < 600
          ? err.status
          : code === "upstream_timeout"
            ? 504
            : 502;
      return errorResponse(code, err.safeMessage, http, {
        status: err.status,
      });
    }
    const msg = err instanceof Error ? err.message : "Unexpected server error";
    return errorResponse("unknown", msg.slice(0, 300), 500);
  }
}
