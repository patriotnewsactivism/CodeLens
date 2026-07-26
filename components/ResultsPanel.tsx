"use client";

import type { AnalysisResult, TaskId } from "@/lib/types";
import { TASKS } from "@/lib/types";
import { CodeBlock } from "./CodeBlock";

interface ResultsPanelProps {
  loading: boolean;
  error: string | null;
  rawText: string | null;
  parseError: boolean;
  result: AnalysisResult | null;
  requestedTasks: TaskId[];
  missingTasks: TaskId[];
  codeLanguage: string;
}

export function ResultsPanel({
  loading,
  error,
  rawText,
  parseError,
  result,
  requestedTasks,
  missingTasks,
  codeLanguage,
}: ResultsPanelProps) {
  if (loading) {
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

  if (error && parseError && rawText) {
    return (
      <div className="results-panel">
        <div className="result-card error-card">
          <h3>Could not parse model JSON</h3>
          <p className="muted">{error}</p>
          <p className="muted">
            The raw model output is shown below so you can still inspect it.
          </p>
          <CodeBlock code={rawText} language="text" showLineNumbers={false} />
        </div>
      </div>
    );
  }

  if (error) {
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
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="results-panel">
        <div className="pane-empty">
          <p>Results appear here</p>
          <span>
            Enable tasks, then hit Analyze. Output comes from a live grok-4.5
            call — nothing is mocked.
          </span>
        </div>
      </div>
    );
  }

  const missing = new Set(missingTasks);

  return (
    <div className="results-panel">
      <div className="results-stack">
        {requestedTasks.includes("explain") && (
          <section className="result-card">
            <header className="result-card-header">
              <h3>Explain</h3>
            </header>
            {result.explanation ? (
              <p className="explanation-text">{result.explanation}</p>
            ) : missing.has("explain") ? (
              <p className="missing-task">
                The model did not return an explanation for this request.
              </p>
            ) : null}
          </section>
        )}

        {requestedTasks.includes("fixBugs") && (
          <section className="result-card">
            <header className="result-card-header">
              <h3>Fix Bugs</h3>
            </header>
            {result.bug_fixes ? (
              <div className="bug-fixes">
                <p className="bug-summary">{result.bug_fixes.summary}</p>
                {result.bug_fixes.issues.length > 0 && (
                  <ul className="issue-list">
                    {result.bug_fixes.issues.map((issue, i) => (
                      <li key={i}>{issue}</li>
                    ))}
                  </ul>
                )}
                {result.bug_fixes.fixed_code && (
                  <CodeBlock
                    code={result.bug_fixes.fixed_code}
                    language={codeLanguage}
                  />
                )}
              </div>
            ) : missing.has("fixBugs") ? (
              <p className="missing-task">
                The model did not return bug fix results for this request.
              </p>
            ) : null}
          </section>
        )}

        {requestedTasks.includes("generateTests") && (
          <section className="result-card">
            <header className="result-card-header">
              <h3>Generate Tests</h3>
              {result.tests?.framework && (
                <span className="framework-badge">{result.tests.framework}</span>
              )}
            </header>
            {result.tests ? (
              <CodeBlock
                code={result.tests.code}
                language={inferTestLanguage(result.tests.framework, codeLanguage)}
              />
            ) : missing.has("generateTests") ? (
              <p className="missing-task">
                The model did not return tests for this request.
              </p>
            ) : null}
          </section>
        )}

        {requestedTasks.includes("suggestImprovements") && (
          <section className="result-card">
            <header className="result-card-header">
              <h3>Suggest Improvements</h3>
            </header>
            {result.improvements ? (
              <ul className="improvement-list">
                {result.improvements.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            ) : missing.has("suggestImprovements") ? (
              <p className="missing-task">
                The model did not return improvement suggestions for this
                request.
              </p>
            ) : null}
          </section>
        )}
      </div>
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
