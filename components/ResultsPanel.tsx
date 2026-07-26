"use client";

import { useState, type ReactNode } from "react";
import type { AnalysisResult, TaskId, TaskPanelState } from "@/lib/types";
import { TASKS } from "@/lib/types";
import { downloadTextFile, testFilenameFor } from "@/lib/upload";
import { CodeBlock } from "./CodeBlock";
import { DiffView } from "./DiffView";

interface ResultsPanelProps {
  /** Legacy single-shot loading (repo mode or fallback) */
  loading?: boolean;
  error?: string | null;
  rawText?: string | null;
  parseError?: boolean;
  result?: AnalysisResult | null;
  requestedTasks: TaskId[];
  missingTasks?: TaskId[];
  codeLanguage: string;
  sourceCode?: string;
  sourceFilename?: string;
  /** Per-task parallel panel state (v1.1) */
  panels?: Partial<Record<TaskId, TaskPanelState>>;
  onRetry?: () => void;
  onRetryTask?: (task: TaskId) => void;
  repoSummary?: string | null;
  repoLoading?: boolean;
}

export function ResultsPanel({
  loading,
  error,
  rawText,
  parseError,
  result,
  requestedTasks,
  missingTasks = [],
  codeLanguage,
  sourceCode = "",
  sourceFilename = "code.txt",
  panels,
  onRetry,
  onRetryTask,
  repoSummary,
  repoLoading,
}: ResultsPanelProps) {
  const usePanels = Boolean(panels);
  const anyLoading =
    loading ||
    repoLoading ||
    (panels &&
      requestedTasks.some((t) => panels[t]?.status === "loading"));
  const panelsActive =
    usePanels &&
    requestedTasks.some(
      (t) => panels?.[t] && panels[t]!.status !== "idle"
    );

  if (!usePanels && loading) {
    return (
      <div className="results-panel">
        <div className="results-loading">
          <div className="spinner" />
          <p>Analyzing with grok-4.5…</p>
          <span>Real xAI Responses API call in progress</span>
          <div className="loading-tasks">
            {requestedTasks.map((id) => {
              const t = TASKS.find((x) => x.id === id);
              return (
                <span key={id} className="loading-chip">
                  {t?.label ?? id}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (!panelsActive && error && parseError && rawText) {
    return (
      <div className="results-panel">
        <div className="result-card error-card">
          <h3>Could not parse model JSON</h3>
          <p className="muted">{error}</p>
          <p className="muted">
            The raw model output is shown below so you can still inspect it.
          </p>
          <CodeBlock code={rawText} language="text" showLineNumbers={false} />
          {onRetry && (
            <button type="button" className="btn-secondary retry-btn" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!panelsActive && error) {
    return (
      <div className="results-panel">
        <div className="result-card error-card">
          <h3>Analysis failed</h3>
          <pre className="error-pre">{error}</pre>
          {error.includes("console.x.ai") && (
            <p className="setup-hint">
              Generate a key at{" "}
              <a href="https://console.x.ai" target="_blank" rel="noreferrer">
                console.x.ai
              </a>{" "}
              then run{" "}
              <code>export XAI_API_KEY=&quot;xai-...&quot;</code> and restart.
            </p>
          )}
          {onRetry && (
            <button type="button" className="btn-secondary retry-btn" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const hasAnyResult =
    result ||
    repoSummary ||
    (panels &&
      requestedTasks.some(
        (t) =>
          panels[t]?.status === "success" ||
          panels[t]?.status === "error" ||
          panels[t]?.status === "loading"
      ));

  if (!hasAnyResult && !anyLoading) {
    return (
      <div className="results-panel">
        <div className="pane-empty">
          <p>Results appear here</p>
          <span>
            Select a file, enable tasks, then hit Analyze. Output comes from a
            live grok-4.5 call — nothing is mocked.
          </span>
        </div>
      </div>
    );
  }

  const missing = new Set(missingTasks);
  const merged = mergeResult(result, panels, requestedTasks);

  return (
    <div className="results-panel">
      <div className="results-stack">
        {(repoLoading || repoSummary) && (
          <section className="result-card">
            <header className="result-card-header">
              <h3>Repo summary</h3>
            </header>
            {repoLoading ? (
              <PanelLoading label="Repo summary" />
            ) : (
              <p className="explanation-text">{repoSummary}</p>
            )}
          </section>
        )}

        {requestedTasks.includes("explain") && (
          <TaskSection
            title="Explain"
            taskId="explain"
            panel={panels?.explain}
            onRetryTask={onRetryTask}
          >
            {merged.explanation ? (
              <p className="explanation-text">{merged.explanation}</p>
            ) : missing.has("explain") ? (
              <p className="missing-task">
                No result returned for this task
              </p>
            ) : null}
          </TaskSection>
        )}

        {requestedTasks.includes("fixBugs") && (
          <TaskSection
            title="Fix Bugs"
            taskId="fixBugs"
            panel={panels?.fixBugs}
            onRetryTask={onRetryTask}
          >
            {merged.bug_fixes ? (
              <BugFixesBlock
                bugFixes={merged.bug_fixes}
                codeLanguage={codeLanguage}
                sourceCode={sourceCode}
                sourceFilename={sourceFilename}
              />
            ) : missing.has("fixBugs") ? (
              <p className="missing-task">No result returned for this task</p>
            ) : null}
          </TaskSection>
        )}

        {requestedTasks.includes("generateTests") && (
          <TaskSection
            title="Generate Tests"
            taskId="generateTests"
            panel={panels?.generateTests}
            onRetryTask={onRetryTask}
            badge={merged.tests?.framework}
          >
            {merged.tests ? (
              <TestsBlock
                tests={merged.tests}
                codeLanguage={codeLanguage}
                sourceFilename={sourceFilename}
              />
            ) : missing.has("generateTests") ? (
              <p className="missing-task">No result returned for this task</p>
            ) : null}
          </TaskSection>
        )}

        {requestedTasks.includes("suggestImprovements") && (
          <TaskSection
            title="Suggest Improvements"
            taskId="suggestImprovements"
            panel={panels?.suggestImprovements}
            onRetryTask={onRetryTask}
          >
            {merged.improvements ? (
              <ul className="improvement-list">
                {merged.improvements.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            ) : missing.has("suggestImprovements") ? (
              <p className="missing-task">No result returned for this task</p>
            ) : null}
          </TaskSection>
        )}
      </div>
    </div>
  );
}

function mergeResult(
  result: AnalysisResult | null | undefined,
  panels: Partial<Record<TaskId, TaskPanelState>> | undefined,
  tasks: TaskId[]
): AnalysisResult {
  const out: AnalysisResult = { ...(result || {}) };
  if (!panels) return out;
  for (const t of tasks) {
    const p = panels[t];
    if (p?.status === "success" && p.result) {
      if (t === "explain" && p.result.explanation) out.explanation = p.result.explanation;
      if (t === "fixBugs" && p.result.bug_fixes) out.bug_fixes = p.result.bug_fixes;
      if (t === "generateTests" && p.result.tests) out.tests = p.result.tests;
      if (t === "suggestImprovements" && p.result.improvements)
        out.improvements = p.result.improvements;
    }
  }
  return out;
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div className="panel-loading">
      <div className="spinner sm" />
      <span>Loading {label}…</span>
    </div>
  );
}

function TaskSection({
  title,
  taskId,
  panel,
  onRetryTask,
  badge,
  children,
}: {
  title: string;
  taskId: TaskId;
  panel?: TaskPanelState;
  onRetryTask?: (task: TaskId) => void;
  badge?: string;
  children: ReactNode;
}) {
  if (panel?.status === "loading") {
    return (
      <section className="result-card">
        <header className="result-card-header">
          <h3>{title}</h3>
        </header>
        <PanelLoading label={title} />
      </section>
    );
  }

  if (panel?.status === "error") {
    return (
      <section className="result-card error-card">
        <header className="result-card-header">
          <h3>{title}</h3>
        </header>
        <pre className="error-pre">{panel.error}</pre>
        {panel.parseError && panel.rawText && (
          <CodeBlock code={panel.rawText} language="text" showLineNumbers={false} />
        )}
        {onRetryTask && (
          <button
            type="button"
            className="btn-secondary retry-btn"
            onClick={() => onRetryTask(taskId)}
          >
            Retry {title}
          </button>
        )}
      </section>
    );
  }

  if (panel && panel.status === "idle" && !children) {
    return null;
  }

  return (
    <section className="result-card">
      <header className="result-card-header">
        <h3>{title}</h3>
        {badge && <span className="framework-badge">{badge}</span>}
      </header>
      {children}
    </section>
  );
}

function BugFixesBlock({
  bugFixes,
  codeLanguage,
  sourceCode,
  sourceFilename,
}: {
  bugFixes: NonNullable<AnalysisResult["bug_fixes"]>;
  codeLanguage: string;
  sourceCode: string;
  sourceFilename: string;
}) {
  const [showDiff, setShowDiff] = useState(false);

  return (
    <div className="bug-fixes">
      <p className="bug-summary">{bugFixes.summary}</p>
      {bugFixes.issues.length > 0 && (
        <ul className="issue-list">
          {bugFixes.issues.map((issue, i) => (
            <li key={i}>{issue}</li>
          ))}
        </ul>
      )}
      {bugFixes.fixed_code && (
        <>
          <div className="result-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                downloadTextFile(sourceFilename, bugFixes.fixed_code)
              }
            >
              Download fixed file
            </button>
            {sourceCode && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowDiff((v) => !v)}
              >
                {showDiff ? "Hide diff" : "View diff"}
              </button>
            )}
          </div>
          {showDiff && sourceCode && (
            <DiffView
              original={sourceCode}
              fixed={bugFixes.fixed_code}
              filename={sourceFilename}
            />
          )}
          <CodeBlock code={bugFixes.fixed_code} language={codeLanguage} />
        </>
      )}
    </div>
  );
}

function TestsBlock({
  tests,
  codeLanguage,
  sourceFilename,
}: {
  tests: NonNullable<AnalysisResult["tests"]>;
  codeLanguage: string;
  sourceFilename: string;
}) {
  const testName = testFilenameFor(sourceFilename, codeLanguage);
  return (
    <div className="tests-block">
      <div className="result-actions">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => downloadTextFile(testName, tests.code)}
        >
          Download {testName}
        </button>
      </div>
      <CodeBlock
        code={tests.code}
        language={inferTestLanguage(tests.framework, codeLanguage)}
      />
    </div>
  );
}

function inferTestLanguage(framework: string, sourceLang: string): string {
  const f = framework.toLowerCase();
  if (f.includes("pytest") || f.includes("unittest")) return "python";
  if (f.includes("jest") || f.includes("vitest") || f.includes("mocha")) {
    return sourceLang === "typescript" || sourceLang === "tsx"
      ? "typescript"
      : "javascript";
  }
  return sourceLang;
}
