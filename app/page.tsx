"use client";

import { useCallback, useMemo, useState } from "react";
import { CodeViewer } from "@/components/CodeViewer";
import { DropZone } from "@/components/DropZone";
import { FileTree } from "@/components/FileTree";
import { ResultsPanel } from "@/components/ResultsPanel";
import { SampleLoader } from "@/components/SampleLoader";
import { TaskToggles } from "@/components/TaskToggles";
import { SAMPLES } from "@/lib/samples";
import type {
  AnalysisResult,
  CodeFile,
  TaskId,
  UploadNotice,
} from "@/lib/types";
import { processUploadedFiles } from "@/lib/upload";

const DEFAULT_TASKS: Record<TaskId, boolean> = {
  explain: true,
  fixBugs: true,
  generateTests: true,
  suggestImprovements: true,
};

export default function HomePage() {
  const [files, setFiles] = useState<CodeFile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notices, setNotices] = useState<UploadNotice[]>([]);
  const [tasks, setTasks] = useState(DEFAULT_TASKS);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [parseError, setParseError] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [requestedTasks, setRequestedTasks] = useState<TaskId[]>([]);
  const [missingTasks, setMissingTasks] = useState<TaskId[]>([]);

  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedId) ?? null,
    [files, selectedId]
  );

  const enabledTasks = useMemo(
    () =>
      (Object.keys(tasks) as TaskId[]).filter((id) => tasks[id]),
    [tasks]
  );

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    const { files: next, notices: n } = await processUploadedFiles(fileList);
    setFiles(next);
    setNotices(n);
    setSelectedId(next[0]?.id ?? null);
    clearResults();
  }, []);

  const loadSample = useCallback((sampleId: string) => {
    const sample = SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    const file: CodeFile = {
      ...sample.file,
      id: `sample-${sample.id}-${Date.now()}`,
    };
    setFiles([file]);
    setSelectedId(file.id);
    setNotices([
      {
        type: "info",
        message: `Loaded sample “${sample.title}” (${sample.file.language}).`,
      },
    ]);
    clearResults();
  }, []);

  function clearResults() {
    setError(null);
    setRawText(null);
    setParseError(false);
    setResult(null);
    setRequestedTasks([]);
    setMissingTasks([]);
  }

  async function runAnalyze() {
    if (enabledTasks.length === 0) {
      setError("Enable at least one analysis task.");
      setResult(null);
      return;
    }
    if (files.length === 0) {
      setError("Load a sample or upload source files first.");
      setResult(null);
      return;
    }

    setLoading(true);
    clearResults();
    setRequestedTasks(enabledTasks);

    try {
      const body =
        selectedFile != null
          ? {
              code: selectedFile.content,
              language: selectedFile.language,
              filename: selectedFile.path,
              tasks: enabledTasks,
            }
          : {
              code: "",
              language: "multi",
              filename: "codebase",
              tasks: enabledTasks,
              files: files.map((f) => ({
                path: f.path,
                language: f.language,
                content: f.content,
              })),
            };

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!data.ok) {
        setError(data.error || `Request failed (HTTP ${res.status})`);
        setParseError(Boolean(data.parseError));
        setRawText(typeof data.rawText === "string" ? data.rawText : null);
        setResult(null);
        return;
      }

      setResult(data.result);
      setRequestedTasks(data.requestedTasks ?? enabledTasks);
      setMissingTasks(data.missingTasks ?? []);
      setError(null);
      setParseError(false);
      setRawText(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Network error calling /api/analyze";
      setError(msg);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  const statusLabel = loading
    ? "Calling grok-4.5…"
    : error
      ? "Error"
      : result
        ? "Analysis complete"
        : files.length
          ? `${files.length} file${files.length === 1 ? "" : "s"} ready`
          : "Waiting for code";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">CL</div>
          <div className="brand-text">
            <h1>Code Lens</h1>
            <p>Analyze code with grok-4.5 — explain, fix, test, improve</p>
          </div>
        </div>
        <div className="header-actions">
          <TaskToggles
            enabled={tasks}
            disabled={loading}
            onChange={(id, value) =>
              setTasks((prev) => ({ ...prev, [id]: value }))
            }
          />
          <button
            type="button"
            className="btn-primary"
            disabled={loading || enabledTasks.length === 0 || files.length === 0}
            onClick={runAnalyze}
          >
            {loading ? "Analyzing…" : "Analyze"}
          </button>
        </div>
      </header>

      <main className="app-main">
        <section className="pane left-pane" aria-label="Files">
          <div className="pane-header">
            <h2>Files</h2>
            {files.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                disabled={loading}
                onClick={() => {
                  setFiles([]);
                  setSelectedId(null);
                  setNotices([]);
                  clearResults();
                }}
              >
                Clear
              </button>
            )}
          </div>
          <div className="pane-body">
            <DropZone onFiles={handleFiles} disabled={loading} />
            {notices.length > 0 && (
              <div className="notices">
                {notices.map((n, i) => (
                  <div key={i} className={`notice ${n.type}`}>
                    {n.message}
                  </div>
                ))}
              </div>
            )}
            <FileTree
              files={files}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
            <SampleLoader onLoad={loadSample} disabled={loading} />
          </div>
        </section>

        <section className="pane" aria-label="Code">
          <div className="pane-header">
            <h2>Code</h2>
          </div>
          <div className="pane-body">
            <CodeViewer
              file={selectedFile}
              multiFileCount={selectedId === null ? files.length : 0}
            />
          </div>
        </section>

        <section className="pane" aria-label="Analysis results">
          <div className="pane-header">
            <h2>Results</h2>
          </div>
          <div className="pane-body">
            <ResultsPanel
              loading={loading}
              error={error}
              rawText={rawText}
              parseError={parseError}
              result={result}
              requestedTasks={requestedTasks.length ? requestedTasks : enabledTasks}
              missingTasks={missingTasks}
              codeLanguage={selectedFile?.language ?? "javascript"}
            />
          </div>
        </section>
      </main>

      <footer className="status-bar">
        <span>
          <span
            className={`status-dot ${loading ? "busy" : error ? "err" : ""}`}
          />
          {statusLabel}
        </span>
        <span>
          xAI Responses API · model <code>grok-4.5</code> · key stays server-side
        </span>
      </footer>
    </div>
  );
}
