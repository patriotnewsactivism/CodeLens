import { NextRequest, NextResponse } from "next/server";
import {
  buildAnalysisPrompt,
  callGrok,
  GrokError,
  isApiKeyConfigured,
  missingKeyMessage,
} from "@/lib/grok";
import { parseAnalysisJson } from "@/lib/parse-response";
import type { AnalyzeRequest, TaskId } from "@/lib/types";
import { TASKS } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const VALID_TASKS = new Set<TaskId>(TASKS.map((t) => t.id));
const MAX_CODE_CHARS = 200_000;
const MAX_FILES = 40;

export async function POST(req: NextRequest) {
  if (!isApiKeyConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error: missingKeyMessage(),
        status: 503,
      },
      { status: 503 }
    );
  }

  let body: AnalyzeRequest;
  try {
    body = (await req.json()) as AnalyzeRequest;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const tasks = Array.isArray(body.tasks)
    ? body.tasks.filter((t): t is TaskId => VALID_TASKS.has(t as TaskId))
    : [];

  if (tasks.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Select at least one analysis task." },
      { status: 400 }
    );
  }

  const hasFiles = Array.isArray(body.files) && body.files.length > 0;
  const code = typeof body.code === "string" ? body.code : "";
  const language = typeof body.language === "string" ? body.language : "text";
  const filename =
    typeof body.filename === "string" ? body.filename : undefined;

  if (!hasFiles && !code.trim()) {
    return NextResponse.json(
      { ok: false, error: "No code provided to analyze." },
      { status: 400 }
    );
  }

  let files = hasFiles
    ? body.files!.slice(0, MAX_FILES).map((f) => ({
        path: String(f.path || "file").slice(0, 500),
        language: String(f.language || "text").slice(0, 40),
        content: String(f.content || "").slice(0, 50_000),
      }))
    : undefined;

  // Cap total payload size
  if (files) {
    let total = 0;
    const capped = [];
    for (const f of files) {
      if (total + f.content.length > MAX_CODE_CHARS) break;
      total += f.content.length;
      capped.push(f);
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
  });

  try {
    const rawText = await callGrok(prompt);
    const parsed = parseAnalysisJson(rawText, tasks);

    if (!parsed.ok) {
      return NextResponse.json({
        ok: false,
        error: parsed.error,
        rawText: parsed.rawText,
        parseError: true,
      });
    }

    return NextResponse.json({
      ok: true,
      result: parsed.result,
      requestedTasks: tasks,
      missingTasks: parsed.missingTasks,
    });
  } catch (err) {
    if (err instanceof GrokError) {
      return NextResponse.json(
        {
          ok: false,
          error: err.safeMessage,
          status: err.status,
        },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
      );
    }
    const msg = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json(
      { ok: false, error: msg.slice(0, 300) },
      { status: 500 }
    );
  }
}
