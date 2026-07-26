export type TaskId =
  | "explain"
  | "fixBugs"
  | "generateTests"
  | "suggestImprovements";

export interface TaskConfig {
  id: TaskId;
  label: string;
  description: string;
  responseKey: "explanation" | "bug_fixes" | "tests" | "improvements";
}

export const TASKS: TaskConfig[] = [
  {
    id: "explain",
    label: "Explain",
    description: "Plain-English explanation of what the code does",
    responseKey: "explanation",
  },
  {
    id: "fixBugs",
    label: "Fix Bugs",
    description: "Identify likely bugs and propose corrected code",
    responseKey: "bug_fixes",
  },
  {
    id: "generateTests",
    label: "Generate Tests",
    description: "Produce unit tests in an appropriate framework",
    responseKey: "tests",
  },
  {
    id: "suggestImprovements",
    label: "Suggest Improvements",
    description: "Actionable refactors and quality suggestions",
    responseKey: "improvements",
  },
];

export interface CodeFile {
  id: string;
  name: string;
  path: string;
  content: string;
  language: string;
  size: number;
  truncated?: boolean;
}

export interface BugFixes {
  summary: string;
  issues: string[];
  fixed_code: string;
}

export interface TestsResult {
  framework: string;
  code: string;
}

export interface AnalysisResult {
  explanation?: string;
  bug_fixes?: BugFixes;
  tests?: TestsResult;
  improvements?: string[];
  repo_summary?: string;
}

export type ErrorCode =
  | "missing_api_key"
  | "bad_request"
  | "upstream_http"
  | "upstream_timeout"
  | "parse_error"
  | "unknown";

export interface AnalyzeError {
  code: ErrorCode;
  message: string;
  status?: number;
  rawText?: string;
}

export interface AnalyzeRequest {
  code: string;
  language: string;
  filename?: string;
  tasks: TaskId[];
  /** Multi-file payload used only in repo mode */
  files?: Array<{ path: string; language: string; content: string }>;
  repoMode?: boolean;
}

export type AnalyzeResponse =
  | {
      ok: true;
      result: AnalysisResult;
      requestedTasks: TaskId[];
      missingTasks: TaskId[];
    }
  | {
      ok: false;
      error: AnalyzeError | string;
      status?: number;
      rawText?: string;
      parseError?: boolean;
    };

export interface UploadNotice {
  type: "skipped" | "truncated" | "info";
  message: string;
}

/** Per-task panel state for parallel analysis (v1.1+) */
export type PanelStatus = "idle" | "loading" | "success" | "error";

export interface TaskPanelState {
  status: PanelStatus;
  result?: AnalysisResult;
  error?: string;
  rawText?: string;
  parseError?: boolean;
}

export interface HistoryEntry {
  id: string;
  timestamp: number;
  filename: string;
  language: string;
  tasks: TaskId[];
  result?: AnalysisResult;
  error?: string;
  codeHash: string;
  code?: string;
  repoMode?: boolean;
}
