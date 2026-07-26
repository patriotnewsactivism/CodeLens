import type {
  AnalysisResult,
  AnalyzeError,
  AnalyzeResponse,
  TaskId,
} from "./types";

export interface AnalyzeParams {
  code: string;
  language: string;
  filename: string;
  tasks: TaskId[];
  files?: Array<{ path: string; language: string; content: string }>;
  repoMode?: boolean;
  signal?: AbortSignal;
}

export interface AnalyzeOk {
  ok: true;
  result: AnalysisResult;
  requestedTasks: TaskId[];
  missingTasks: TaskId[];
}

export interface AnalyzeFail {
  ok: false;
  error: AnalyzeError;
}

export type AnalyzeClientResult = AnalyzeOk | AnalyzeFail;

function normalizeError(data: AnalyzeResponse | null, httpStatus: number): AnalyzeError {
  if (!data || typeof data !== "object") {
    return {
      code: "unknown",
      message: `Request failed (HTTP ${httpStatus})`,
      status: httpStatus,
    };
  }
  if (data.ok) {
    return { code: "unknown", message: "Unexpected success payload" };
  }
  const err = data.error;
  if (typeof err === "string") {
    return {
      code: data.parseError ? "parse_error" : "unknown",
      message: err,
      status: data.status ?? httpStatus,
      rawText: data.rawText,
    };
  }
  if (err && typeof err === "object") {
    return {
      code: err.code || (data.parseError ? "parse_error" : "unknown"),
      message: err.message || "Analysis failed",
      status: err.status ?? data.status ?? httpStatus,
      rawText: err.rawText ?? data.rawText,
    };
  }
  return {
    code: "unknown",
    message: `Request failed (HTTP ${httpStatus})`,
    status: httpStatus,
  };
}

export async function analyzeCode(
  params: AnalyzeParams
): Promise<AnalyzeClientResult> {
  let res: Response;
  try {
    res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: params.code,
        language: params.language,
        filename: params.filename,
        tasks: params.tasks,
        files: params.files,
        repoMode: params.repoMode,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        error: { code: "unknown", message: "Request cancelled." },
      };
    }
    const msg =
      err instanceof Error ? err.message : "Network error calling /api/analyze";
    return {
      ok: false,
      error: { code: "unknown", message: msg },
    };
  }

  let data: AnalyzeResponse | null = null;
  try {
    data = (await res.json()) as AnalyzeResponse;
  } catch {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: `Invalid JSON response (HTTP ${res.status})`,
        status: res.status,
      },
    };
  }

  if (!data.ok) {
    return { ok: false, error: normalizeError(data, res.status) };
  }

  return {
    ok: true,
    result: data.result,
    requestedTasks: data.requestedTasks,
    missingTasks: data.missingTasks,
  };
}
