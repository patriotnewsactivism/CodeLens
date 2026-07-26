/**
 * Server-only xAI Responses API helper.
 * NEVER import this module from client components.
 */
import "@/lib/server-only";

const XAI_RESPONSES_URL = "https://api.x.ai/v1/responses";
const MODEL = "grok-4.5";
const TIMEOUT_MS = 60_000;

export type GrokErrorCode =
  | "missing_api_key"
  | "upstream_http"
  | "upstream_timeout"
  | "unknown";

export class GrokError extends Error {
  status: number;
  safeMessage: string;
  code: GrokErrorCode;

  constructor(status: number, safeMessage: string, code: GrokErrorCode = "unknown") {
    super(safeMessage);
    this.name = "GrokError";
    this.status = status;
    this.safeMessage = safeMessage;
    this.code = code;
  }
}

export function isApiKeyConfigured(): boolean {
  const key = process.env.XAI_API_KEY;
  return Boolean(key && key.trim() && !key.includes("your-key-here"));
}

export function missingKeyMessage(): string {
  return [
    "XAI_API_KEY is not set on the server.",
    "Generate a key at https://console.x.ai then export it:",
    '  export XAI_API_KEY="xai-..."',
    "On Windows PowerShell:",
    '  $env:XAI_API_KEY="xai-..."',
    "Or add it to .env.local and restart the server.",
  ].join("\n");
}

/**
 * Extract plain text from a Responses API payload.
 * Prefer top-level output_text; otherwise join output[].content[] output_text parts.
 */
export function extractOutputText(data: unknown): string {
  if (!data || typeof data !== "object") return "";

  const obj = data as Record<string, unknown>;

  if (typeof obj.output_text === "string" && obj.output_text.length > 0) {
    return obj.output_text;
  }

  const parts: string[] = [];
  const output = obj.output;
  if (Array.isArray(output)) {
    for (const item of output) {
      if (!item || typeof item !== "object") continue;
      const content = (item as Record<string, unknown>).content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (!block || typeof block !== "object") continue;
        const b = block as Record<string, unknown>;
        if (
          (b.type === "output_text" || b.type === "text") &&
          typeof b.text === "string"
        ) {
          parts.push(b.text);
        }
      }
    }
  }

  return parts.join("\n");
}

/** Strip secrets from error strings before returning to clients. */
function sanitizeErrorText(text: string): string {
  return text
    .replace(/xai-[A-Za-z0-9_\-]+/g, "[redacted]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .slice(0, 500);
}

/**
 * Call xAI Responses API with the given input prompt.
 * Returns raw model text (not yet JSON-parsed).
 */
export async function callGrok(input: string): Promise<string> {
  if (!isApiKeyConfigured()) {
    throw new GrokError(503, missingKeyMessage(), "missing_api_key");
  }

  const apiKey = process.env.XAI_API_KEY!.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(XAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        input,
        temperature: 0.2,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new GrokError(
        504,
        "xAI API request timed out after 60 seconds. Try again with a smaller file or fewer tasks.",
        "upstream_timeout"
      );
    }
    const msg = err instanceof Error ? err.message : "Network error";
    throw new GrokError(
      502,
      `Failed to reach xAI API: ${sanitizeErrorText(msg)}`,
      "upstream_http"
    );
  } finally {
    clearTimeout(timer);
  }

  const rawBody = await response.text();

  if (!response.ok) {
    let detail = `xAI API error (HTTP ${response.status})`;
    try {
      const parsed = JSON.parse(rawBody) as Record<string, unknown>;
      const errObj = parsed.error;
      if (typeof errObj === "string") {
        detail = `${detail}: ${sanitizeErrorText(errObj)}`;
      } else if (errObj && typeof errObj === "object") {
        const m = (errObj as Record<string, unknown>).message;
        if (typeof m === "string") detail = `${detail}: ${sanitizeErrorText(m)}`;
      } else if (typeof parsed.message === "string") {
        detail = `${detail}: ${sanitizeErrorText(parsed.message)}`;
      }
    } catch {
      if (rawBody) detail = `${detail}: ${sanitizeErrorText(rawBody)}`;
    }
    throw new GrokError(response.status, detail, "upstream_http");
  }

  let data: unknown;
  try {
    data = JSON.parse(rawBody);
  } catch {
    return rawBody;
  }

  const text = extractOutputText(data);
  if (!text) {
    throw new GrokError(
      502,
      "xAI API returned an empty response (no output_text).",
      "upstream_http"
    );
  }
  return text;
}

export function buildAnalysisPrompt(opts: {
  code: string;
  language: string;
  filename?: string;
  tasks: string[];
  files?: Array<{ path: string; language: string; content: string }>;
  repoMode?: boolean;
}): string {
  const taskSet = new Set(opts.tasks);

  const includeExplain = taskSet.has("explain");
  const includeBugs = taskSet.has("fixBugs");
  const includeTests = taskSet.has("generateTests");
  const includeImprovements = taskSet.has("suggestImprovements");
  const includeRepoSummary = Boolean(opts.repoMode);

  const schemaParts: string[] = [];
  if (includeRepoSummary) {
    schemaParts.push(
      `  "repo_summary": "high-level summary of the codebase structure, purpose, and notable risks"`
    );
  }
  if (includeExplain) {
    schemaParts.push(`  "explanation": "plain-English explanation of the code"`);
  }
  if (includeBugs) {
    schemaParts.push(`  "bug_fixes": {
    "summary": "short description of the bugs found",
    "issues": ["bug 1 plus why it is wrong", "bug 2 plus why it is wrong"],
    "fixed_code": "the corrected source code"
  }`);
  }
  if (includeTests) {
    schemaParts.push(`  "tests": {
    "framework": "test framework used",
    "code": "the unit test source code"
  }`);
  }
  if (includeImprovements) {
    schemaParts.push(
      `  "improvements": ["actionable improvement 1", "actionable improvement 2"]`
    );
  }

  const taskInstructions: string[] = [];
  if (includeRepoSummary) {
    taskInstructions.push(
      "- Repo summary: Summarize the multi-file codebase purpose, structure, entrypoints, and top risks. Put this in repo_summary."
    );
  }
  if (includeExplain) {
    taskInstructions.push(
      "- Explain: Write a clear, plain-English explanation of what the code does and how it works."
    );
  }
  if (includeBugs) {
    taskInstructions.push(
      "- Fix Bugs: Identify likely bugs (logic errors, edge cases, off-by-one, null/empty mishandling). List each issue with why it is wrong, and provide fully corrected source in fixed_code. If analyzing multiple files, focus fixed_code on the most critical file and name it in the summary. If no bugs, say so in summary and still return fixed_code equal to the original or lightly cleaned."
    );
  }
  if (includeTests) {
    taskInstructions.push(
      "- Generate Tests: Produce complete, runnable unit tests in the most appropriate framework for the language (e.g. Jest/Vitest for JS/TS, pytest for Python). Cover happy path and edge cases."
    );
  }
  if (includeImprovements) {
    taskInstructions.push(
      "- Suggest Improvements: List concrete, actionable refactors and quality/performance suggestions. Each item should be a single clear sentence or short paragraph."
    );
  }

  let codeSection: string;
  if (opts.files && opts.files.length > 0) {
    codeSection = opts.files
      .map(
        (f) =>
          `// FILE: ${f.path} (${f.language})\n${f.content}\n// END FILE: ${f.path}`
      )
      .join("\n\n");
  } else {
    const label = opts.filename
      ? `${opts.filename} (${opts.language})`
      : opts.language;
    codeSection = `// FILE: ${label}\n${opts.code}\n// END FILE`;
  }

  return `You are Code Lens, an expert code analysis assistant powered by grok-4.5.

Analyze the following source code and perform ONLY the requested tasks.

Requested tasks:
${taskInstructions.join("\n")}

IMPORTANT OUTPUT RULES:
- Return STRICT JSON only.
- No markdown fences.
- No prose before or after the JSON.
- Only include keys for the tasks that were requested.
- Use this exact shape (omit keys that were not requested):

{
${schemaParts.join(",\n")}
}

SOURCE CODE TO ANALYZE:

${codeSection}
`;
}
