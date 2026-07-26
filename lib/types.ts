export type TaskId = "explain" | "fixBugs" | "generateTests" | "suggestImprovements";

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
}

export interface AnalyzeRequest {
  code: string;
  language: string;
  filename?: string;
  tasks: TaskId[];
  /** When analyzing whole codebase without a single file selected */
  files?: Array<{ path: string; language: string; content: string }>;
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
      error: string;
      status?: number;
      rawText?: string;
      parseError?: boolean;
    };

export interface UploadNotice {
  type: "skipped" | "truncated" | "info";
  message: string;
}
